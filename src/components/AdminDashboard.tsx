import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type { DocumentSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CHAMPIONSHIP_CONFIG,
  CHAMPIONSHIP_TRACKS,
  type CredentialRecord,
  type EditionRecord,
  type PaymentStatus,
} from '../data/championship';
import firestoreRulesText from '../../firestore.rules?raw';
import {
  createAnnouncementAdmin,
  deleteAnnouncementAdmin,
  exportSafeCsv,
  fetchAdminAggregatedStats,
  fetchAdminRegistrationsPage,
  fetchAllRecognitionsAdmin,
  fetchAnnouncements,
  fetchAuditLogsAdmin,
  fetchEditions,
  fetchPayouts,
  releaseUtrClaimAdmin,
  saveEditionAdmin,
  savePayoutAdmin,
  searchRegistrationExact,
  setRecognitionStatusAdmin,
  updateRegistrationStatusAdmin,
  type AdminStatsSummary,
  type AnnouncementRecord,
  type AuditLogEntry,
  type PayoutRecord,
  type RegistrationRecord,
} from '../lib/firebase';
import { downloadPaymentReceiptPdf } from '../lib/exporters';
import {
  ADMIN_CHANNEL,
  fetchLearnerStandingsWithMeta,
  formatCountdown,
  run24hBlockSweepAdmin,
  sendAdHocNotification,
  setLearnerBlockedAdmin,
  type InAppNotification,
  type LearnerStanding,
} from '../lib/lifecycle';
import { NotificationsCenter } from './NotificationsCenter';

type AdminTab =
  | 'overview'
  | 'registrations'
  | 'learners'
  | 'editions'
  | 'credentials'
  | 'payouts'
  | 'announcements'
  | 'audit';

interface AdminDashboardProps {
  adminUser: User;
  notifications: InAppNotification[];
  testBusy: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSendTestNotification: () => void;
  onNotificationCreated: (notif: InAppNotification) => void;
  onRefreshNotifications?: () => void;
  onOpenPublicSite: () => void;
  onOpenCredentialStudio: () => void;
  onEditionsChanged: (editions: EditionRecord[]) => void;
  onLogOff: () => void;
}

const STATUS_LABELS: Record<PaymentStatus, string> = {
  pending_verification: 'Pending Review',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  refunded: 'Refunded',
  flagged: 'Flagged',
};

function formatDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function AdminDashboard({
  adminUser,
  notifications,
  testBusy,
  onMarkRead,
  onMarkAllRead,
  onSendTestNotification,
  onNotificationCreated,
  onRefreshNotifications,
  onOpenPublicSite,
  onOpenCredentialStudio,
  onEditionsChanged,
  onLogOff,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [editions, setEditions] = useState<EditionRecord[]>([]);
  const [selectedEditionId, setSelectedEditionId] = useState<string>('all');
  const [stats, setStats] = useState<AdminStatsSummary>({
    total: 0,
    confirmed: 0,
    pending: 0,
    rejected: 0,
    flagged: 0,
    refunded: 0,
    grossConfirmedRevenue: 0,
  });

  // Scalable paginated registrations
  const [rows, setRows] = useState<RegistrationRecord[]>([]);
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>('all');
  const [trackFilter, setTrackFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [regBusy, setRegBusy] = useState(false);
  const [regNotice, setRegNotice] = useState('');

  // Inline note/score modal state
  const [editingRow, setEditingRow] = useState<RegistrationRecord | null>(null);
  const [editNote, setEditNote] = useState('');
  const [editScore, setEditScore] = useState('');

  // Secondary collections
  const [credentials, setCredentials] = useState<CredentialRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [globalBusy, setGlobalBusy] = useState(false);
  const [ledgerError, setLedgerError] = useState('');
  const [rulesCopied, setRulesCopied] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const formatSignedInr = (value: number) =>
    value < 0
      ? `-₹${Math.abs(value).toLocaleString('en-IN')}`
      : `₹${value.toLocaleString('en-IN')}`;

  const handleCopyFirestoreRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setRulesCopied(true);
      window.setTimeout(() => setRulesCopied(false), 2500);
    } catch {
      setRulesCopied(false);
    }
  };

  // Edition creation form
  const [newEdName, setNewEdName] = useState('NEXATHON 4.0');
  const [newEdMonth, setNewEdMonth] = useState('April 2027');
  const [newEdExamDate, setNewEdExamDate] = useState('2027-04-25');
  const [newEdOpenDate, setNewEdOpenDate] = useState('2027-04-01');
  const [newEdCloseDate, setNewEdCloseDate] = useState('2027-04-20');
  const [newEdCap, setNewEdCap] = useState(5000);
  const [newEdPrize, setNewEdPrize] = useState(11000);
  const [newEdFee, setNewEdFee] = useState(199);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<'all' | 'confirmed' | 'pending'>('all');

  // Payout form
  const [payEdition, setPayEdition] = useState<string>(CHAMPIONSHIP_CONFIG.edition);
  const [payName, setPayName] = useState('');
  const [payEmail, setPayEmail] = useState('');
  const [payUpi, setPayUpi] = useState('');
  const [payAmount, setPayAmount] = useState<number>(CHAMPIONSHIP_CONFIG.monthlyPrize);
  const [payUtr, setPayUtr] = useState('');
  const [payStatus, setPayStatus] = useState<'scheduled' | 'disbursed' | 'held'>('scheduled');

  // 24-hour learners & custom text notification composer
  const [learners, setLearners] = useState<LearnerStanding[]>([]);
  const [learnerFilter, setLearnerFilter] = useState<'all' | LearnerStanding['statusLabel']>('all');
  const [learnerNotice, setLearnerNotice] = useState('');
  const [sweepBusy, setSweepBusy] = useState(false);
  const [notifTarget, setNotifTarget] = useState<string>('ADMIN');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifSending, setNotifSending] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (tab !== 'learners') return;
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [tab]);

  const loadAll = useCallback(async () => {
    setGlobalBusy(true);
    try {
      const [edList, statsRes, credList, payList, annList, logs, learnerRes] =
        await Promise.all([
          fetchEditions(),
          fetchAdminAggregatedStats(selectedEditionId),
          fetchAllRecognitionsAdmin(),
          fetchPayouts(),
          fetchAnnouncements(),
          fetchAuditLogsAdmin(150),
          fetchLearnerStandingsWithMeta(),
        ]);
      setEditions(edList);
      onEditionsChanged(edList);
      setStats(statsRes);
      setCredentials(credList);
      setPayouts(payList);
      setAnnouncements(annList);
      setAuditLogs(logs);
      setLearners(learnerRes.standings);
      setLedgerError(learnerRes.error ?? '');
    } finally {
      setGlobalBusy(false);
    }
  }, [selectedEditionId, onEditionsChanged]);

  const loadRegistrationsFirstPage = useCallback(async () => {
    setRegBusy(true);
    setRegNotice('');
    setSearchActive(false);
    setSelectedIds(new Set());
    try {
      const page = await fetchAdminRegistrationsPage({
        editionId: selectedEditionId,
        statusFilter,
        trackFilter,
        pageSize: 50,
      });
      setRows(page.rows);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
      if (page.error) setRegNotice(page.error);
    } finally {
      setRegBusy(false);
    }
  }, [selectedEditionId, statusFilter, trackFilter]);

  const loadMoreRegistrations = async () => {
    if (!cursor || !hasMore) return;
    setRegBusy(true);
    try {
      const page = await fetchAdminRegistrationsPage({
        editionId: selectedEditionId,
        statusFilter,
        trackFilter,
        pageSize: 50,
        cursor,
      });
      setRows((prev) => [...prev, ...page.rows]);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } finally {
      setRegBusy(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void loadRegistrationsFirstPage();
  }, [loadRegistrationsFirstPage]);

  const handleExactSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      void loadRegistrationsFirstPage();
      return;
    }
    setRegBusy(true);
    setRegNotice('');
    setSearchActive(true);
    try {
      const exact = await searchRegistrationExact(searchTerm);
      if (exact.length > 0) {
        setRows(exact);
        setHasMore(false);
        setRegNotice(`Found ${exact.length} exact match(es) across all records.`);
      } else {
        // Fallback filter inside loaded rows by name substring
        const q = searchTerm.trim().toLowerCase();
        const filtered = rows.filter(
          (r) =>
            r.fullName.toLowerCase().includes(q) ||
            r.email.toLowerCase().includes(q) ||
            r.utr.toLowerCase().includes(q) ||
            r.country.toLowerCase().includes(q)
        );
        setRows(filtered);
        setHasMore(false);
        setRegNotice(
          filtered.length
            ? `Showing ${filtered.length} loaded match(es).`
            : 'No registration matched that exact UTR, email, or document ID.'
        );
      }
    } finally {
      setRegBusy(false);
    }
  };

  const handleStatusChange = async (
    row: RegistrationRecord,
    nextStatus: PaymentStatus,
    note = '',
    score?: string
  ) => {
    setRegBusy(true);
    try {
      const result = await updateRegistrationStatusAdmin(
        adminUser,
        row.id,
        nextStatus,
        note,
        score
      );
      if (result.ok) {
        setRows((prev) =>
          prev.map((r) =>
            r.id === row.id
              ? {
                  ...r,
                  paymentStatus: nextStatus,
                  verifiedBy: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
                  receiptNumber: result.receiptNumber ?? r.receiptNumber,
                  verifiedAtMs: result.verifiedAtMs ?? r.verifiedAtMs,
                  verifiedAtDisplay: result.verifiedAtDisplay ?? r.verifiedAtDisplay,
                  adminNote: note || r.adminNote,
                  score: score ?? r.score,
                }
              : r
          )
        );
        setRegNotice(
          nextStatus === 'confirmed' && result.receiptNumber
            ? `Verified ${row.fullName} → Auto-receipt ${result.receiptNumber} issued, sent to participant's in-app notifications, and 24-hour timer cleared.`
            : `Updated ${row.fullName} → ${STATUS_LABELS[nextStatus]} (participant notified in-app).`
        );
        void loadAll();
        onRefreshNotifications?.();
      } else {
        setRegNotice('Update failed. Confirm firestore.rules allow admin updates.');
      }
    } finally {
      setRegBusy(false);
    }
  };

  const handleBulkStatus = async (nextStatus: PaymentStatus) => {
    if (selectedIds.size === 0) return;
    setRegBusy(true);
    let updated = 0;
    try {
      const targets = rows.filter((r) => selectedIds.has(r.id));
      for (const row of targets) {
        const result = await updateRegistrationStatusAdmin(
          adminUser,
          row.id,
          nextStatus,
          `Bulk action (${targets.length} selected)`
        );
        if (result.ok) updated++;
      }
      setRegNotice(
        nextStatus === 'confirmed'
          ? `Verified ${updated} of ${targets.length} selected registrations. Auto-receipts and in-app notifications dispatched.`
          : `Updated ${updated} of ${targets.length} selected registrations.`
      );
      setSelectedIds(new Set());
      void loadRegistrationsFirstPage();
      void loadAll();
      onRefreshNotifications?.();
    } finally {
      setRegBusy(false);
    }
  };

  const handleCreateEdition = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `nexathon-${newEdExamDate.slice(0, 7)}`;
    const edition: EditionRecord = {
      id,
      name: newEdName.trim(),
      monthLabel: newEdMonth.trim(),
      examDate: newEdExamDate,
      registrationOpenDate: newEdOpenDate,
      registrationCloseDate: newEdCloseDate,
      prizeAmount: Number(newEdPrize) || 11000,
      entryFee: Number(newEdFee) || 199,
      maxCapacity: Math.min(50000, Math.max(100, Number(newEdCap) || 5000)),
      status: 'open',
      themeNote: 'Monthly global championship edition',
    };
    const ok = await saveEditionAdmin(adminUser, edition);
    if (ok) {
      setRegNotice(`Saved edition ${edition.name}.`);
      void loadAll();
    } else {
      setRegNotice('Could not save edition. Verify Firestore admin rules.');
    }
  };

  const handleToggleEditionStatus = async (
    ed: EditionRecord,
    nextStatus: EditionRecord['status']
  ) => {
    const ok = await saveEditionAdmin(adminUser, { ...ed, status: nextStatus });
    if (ok) void loadAll();
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    const created = await createAnnouncementAdmin(adminUser, {
      title: annTitle.trim(),
      message: annBody.trim(),
      audience: annAudience,
      editionId: selectedEditionId,
    });
    if (created) {
      setAnnTitle('');
      setAnnBody('');
      setAnnouncements((prev) => [created, ...prev]);
      onRefreshNotifications?.();
    }
  };

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await savePayoutAdmin(adminUser, {
      edition: payEdition,
      winnerName: payName.trim(),
      winnerEmail: payEmail.trim(),
      upiId: payUpi.trim(),
      amount: Number(payAmount) || CHAMPIONSHIP_CONFIG.monthlyPrize,
      payoutUtr: payUtr.trim(),
      status: payStatus,
    });
    if (saved) {
      setPayouts((prev) => [saved, ...prev]);
      setPayName('');
      setPayEmail('');
      setPayUpi('');
      setPayUtr('');
      onRefreshNotifications?.();
    }
  };

  const handleCopyVerifyUrl = async (id: string) => {
    const url = `${window.location.origin}${window.location.pathname}?verify=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  // Breakdowns computed cleanly from loaded rows for quick operational insight
  const trackCounts = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => map.set(r.track, (map.get(r.track) ?? 0) + 1));
    return CHAMPIONSHIP_TRACKS.map((t) => ({
      name: t.shortName,
      count: map.get(t.name) ?? 0,
    }));
  }, [rows]);

  const countryCounts = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => map.set(r.country || 'India', (map.get(r.country || 'India') ?? 0) + 1));
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [rows]);

  const maxTrackCount = Math.max(1, ...trackCounts.map((t) => t.count));
  const capacityPct = Math.min(
    100,
    (stats.total / CHAMPIONSHIP_CONFIG.maxCapacityPerEdition) * 100
  );

  const filteredLogs = useMemo(() => {
    if (!auditSearch.trim()) return auditLogs;
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q) ||
        l.target.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const toggleSelectAll = () => {
    if (selectedIds.size === rows.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map((r) => r.id)));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const unreadAlerts = notifications.filter((n) => !n.read).length;

  const filteredLearners = useMemo(() => {
    if (learnerFilter === 'all') return learners;
    return learners.filter((l) => l.statusLabel === learnerFilter);
  }, [learners, learnerFilter]);

  const handleRun24hSweep = async () => {
    setSweepBusy(true);
    setLearnerNotice('');
    try {
      const count = await run24hBlockSweepAdmin(adminUser);
      setLearnerNotice(
        count > 0
          ? `Auto-block sweep permanently blocked ${count} overdue unpaid account(s) and sent in-app alerts.`
          : 'No overdue unpaid learner accounts exceeded the 24-hour window.'
      );
      const updated = await fetchLearnerStandingsWithMeta();
      setLearners(updated.standings);
      setLedgerError(updated.error ?? '');
      onRefreshNotifications?.();
    } finally {
      setSweepBusy(false);
    }
  };

  const handleToggleLearnerBlock = async (learner: LearnerStanding) => {
    const nextBlocked = !learner.blocked;
    const reason = nextBlocked
      ? 'Manually blocked by administrator (unpaid / policy violation).'
      : 'Reinstated by administrator.';
    const ok = await setLearnerBlockedAdmin(
      adminUser,
      learner.uid,
      learner.email,
      nextBlocked,
      reason
    );
    if (ok) {
      setLearners((prev) =>
        prev.map((item) =>
          item.uid === learner.uid
            ? {
                ...item,
                blocked: nextBlocked,
                blockedReason: nextBlocked ? reason : '',
                statusLabel: nextBlocked
                  ? 'blocked'
                  : item.paymentConfirmed
                  ? 'confirmed'
                  : item.hasSubmittedPayment
                  ? 'pending_review'
                  : 'unpaid_active',
              }
            : item
        )
      );
      setLearnerNotice(
        `${nextBlocked ? 'Blocked' : 'Reinstated'} ${learner.email} and dispatched an in-app notification.`
      );
      onRefreshNotifications?.();
    } else {
      setLearnerNotice('Action failed. Confirm updated firestore.rules are deployed.');
    }
  };

  const handleSendCustomNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifBody.trim()) return;
    setNotifSending(true);
    setLearnerNotice('');
    try {
      if (notifTarget === 'ALL_LEARNERS') {
        const targets = learners.filter((l) => !l.isExemptAdmin);
        for (const l of targets) {
          await sendAdHocNotification({
            recipientUid: l.uid,
            recipientEmail: l.email,
            kind: 'broadcast',
            title: notifTitle.trim(),
            body: notifBody.trim(),
            smsPreview: true,
          });
        }
        setLearnerNotice(`Sent in-app text alert to ${targets.length} learner account(s).`);
      } else {
        const selectedLearner = learners.find((l) => l.uid === notifTarget);
        const created = await sendAdHocNotification({
          recipientUid: notifTarget,
          recipientEmail:
            notifTarget === ADMIN_CHANNEL
              ? CHAMPIONSHIP_CONFIG.adminEmail
              : selectedLearner?.email,
          kind: notifTarget === ADMIN_CHANNEL ? 'admin_alert' : 'broadcast',
          title: notifTitle.trim(),
          body: notifBody.trim(),
          smsPreview: true,
        });
        if (notifTarget === ADMIN_CHANNEL) {
          onNotificationCreated(created);
        }
        setLearnerNotice(
          notifTarget === ADMIN_CHANNEL
            ? 'Delivered alert directly to the Admin Inbox.'
            : `Sent in-app text alert to ${selectedLearner?.email ?? notifTarget}.`
        );
      }
      setNotifTitle('');
      setNotifBody('');
    } finally {
      setNotifSending(false);
    }
  };

  return (
    <section
      id="admin-dashboard"
      className="bg-[#FAF8F4] min-h-[calc(100vh-4rem)] border-b border-[#E5DFD5]"
    >
      {/* Obsidian Command Header */}
      <div className="bg-[#0E1726] text-[#FAF8F4] border-b border-[#C9A24B]/30">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <img
              src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
              alt="SarlaYash Blessings official seal"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-contain shrink-0 mt-0.5"
            />
            <div className="space-y-1.5 min-w-0">
              <p className="text-[11px] font-mono tracking-[0.14em] text-[#E8CE82] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>GLOBAL OPERATIONS COMMAND CENTER</span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">{adminUser.email}</span>
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl xl:text-4xl font-semibold text-white leading-tight">
                NEXATHON Monthly Administration
              </h1>
              <p className="text-xs text-[#D9CFC0]">
                Scalable cursor-paginated ledger supporting up to{' '}
                {CHAMPIONSHIP_CONFIG.maxCapacityPerEdition.toLocaleString()} registrations per
                monthly edition · Prize grant {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} / mo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <select
              aria-label="Filter dashboard by edition"
              value={selectedEditionId}
              onChange={(e) => setSelectedEditionId(e.target.value)}
              className="px-3 py-2 text-xs font-mono bg-[#162338] text-white border border-white/20 rounded-sm"
            >
              <option value="all">All Editions</option>
              {editions.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  {ed.name} ({ed.monthLabel})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                void loadAll();
                void loadRegistrationsFirstPage();
              }}
              disabled={globalBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-white/25 text-white hover:bg-white/10 rounded-sm cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${globalBusy ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={onOpenPublicSite}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#E8CE82] text-[#0E1726] hover:bg-[#F2DD9B] rounded-sm cursor-pointer whitespace-nowrap"
            >
              View Public Site
              <ExternalLink className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onLogOff}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#E8CE82]/55 text-[#E8CE82] hover:bg-[#E8CE82] hover:text-[#0E1726] transition-colors rounded-sm cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log Off
            </button>
          </div>
        </div>

        {/* Navigation Tab Rail */}
        <div className="max-w-7xl mx-auto px-5 sm:px-8 overflow-x-auto">
          <div role="tablist" aria-label="Admin workspace sections" className="flex gap-1 min-w-max">
            {(
              [
                ['overview', 'Overview'],
                ['registrations', `Registrations (${stats.total.toLocaleString()})`],
                ['learners', `24h Learners & Alerts${unreadAlerts ? ` (${unreadAlerts})` : ''}`],
                ['editions', `Editions (${editions.length})`],
                ['credentials', `Credentials (${credentials.length})`],
                ['payouts', 'Prize Payouts'],
                ['announcements', 'Announcements'],
                ['audit', 'Audit Log'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`px-4 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === key
                    ? 'border-[#E8CE82] text-white bg-white/5'
                    : 'border-transparent text-[#C9C0B1] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Admin Workspace Content */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 space-y-8">
        {ledgerError && (
          <div
            role="alert"
            className="border border-[#C98A82] bg-[#FDF2F0] text-[#7A1E16] p-4 sm:p-5 text-xs leading-relaxed rounded-sm space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="font-semibold text-sm text-[#7A1E16]">
                  Action needed: Publish Firestore Rules in Firebase Console
                </p>
                <p className="text-[#7A1E16]/90">{ledgerError}</p>
                <p className="text-[#5E5850]">
                  1. Click <strong>Copy firestore.rules</strong> below. 2. Open Firebase Console Rules for{' '}
                  <span className="font-mono text-[#0E1726]">digital-empowerment-bootcamp</span>. 3. Replace existing rules, click <strong>Publish</strong>, then click <strong>Retry Sync</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyFirestoreRules()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0E1726] text-white hover:bg-[#1E3A5F] rounded-sm cursor-pointer whitespace-nowrap"
                >
                  {rulesCopied ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#E8CE82]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {rulesCopied ? 'Copied Rules!' : 'Copy firestore.rules'}
                </button>
                <a
                  href="https://console.firebase.google.com/project/digital-empowerment-bootcamp/firestore/rules"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#7A1E16]/35 bg-white text-[#7A1E16] hover:bg-[#F8E6E3] rounded-sm whitespace-nowrap"
                >
                  Open Firebase Rules
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    void loadAll();
                    void loadRegistrationsFirstPage();
                  }}
                  disabled={globalBusy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#0E1726]/25 bg-white text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${globalBusy ? 'animate-spin' : ''}`} />
                  Retry Sync
                </button>
              </div>
            </div>

            <details className="pt-1 border-t border-[#C98A82]/40">
              <summary className="cursor-pointer font-medium text-[#0E1726] select-none">
                View exact firestore.rules text &amp; indexes link
              </summary>
              <div className="mt-2 space-y-2">
                <p className="text-[11px] text-[#5E5850]">
                  Composite indexes console:{' '}
                  <a
                    href="https://console.firebase.google.com/project/digital-empowerment-bootcamp/firestore/indexes"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[#0E1726]"
                  >
                    Open Firestore Indexes
                  </a>
                </p>
                <pre className="max-h-64 overflow-auto bg-[#0E1726] text-[#F1EDE5] p-3 text-[11px] font-mono rounded-sm whitespace-pre">
                  {firestoreRulesText}
                </pre>
              </div>
            </details>
          </div>
        )}
        {/* Top 4 Server-Aggregated KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#E5DFD5] bg-[#FFFFFF] divide-y sm:divide-y-0 sm:divide-x divide-[#E5DFD5]">
          <div className="p-6 space-y-1.5">
            <p className="text-xs text-[#5E5850]">Total Registrations</p>
            <p className="font-mono text-2xl font-medium text-[#0E1726] tabular-nums">
              {stats.total.toLocaleString()}
              <span className="text-xs text-[#5E5850] font-normal">
                {' '}
                / {CHAMPIONSHIP_CONFIG.maxCapacityPerEdition.toLocaleString()}
              </span>
            </p>
            <div className="h-1 w-full bg-[#F1EDE5] mt-2">
              <div className="h-full bg-[#0E1726]" style={{ width: `${capacityPct}%` }} />
            </div>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs text-[#5E5850]">Confirmed Contenders</p>
            <p className="font-mono text-2xl font-medium text-[#1E5631] tabular-nums">
              {stats.confirmed.toLocaleString()}
            </p>
            <p className="text-xs text-[#5E5850]">Verified UTR seats</p>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs text-[#5E5850]">Pending UTR Review</p>
            <p className="font-mono text-2xl font-medium text-[#8A611C] tabular-nums">
              {stats.pending.toLocaleString()}
            </p>
            <p className="text-xs text-[#5E5850]">
              {stats.flagged} flagged · {stats.rejected} rejected
            </p>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs text-[#5E5850]">Confirmed Collections</p>
            <p className="font-mono text-2xl font-medium text-[#0E1726] tabular-nums">
              ₹{stats.grossConfirmedRevenue.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-[#5E5850]">
              Net after ₹11,000 prize:{' '}
              {formatSignedInr(stats.grossConfirmedRevenue - CHAMPIONSHIP_CONFIG.monthlyPrize)}
            </p>
          </div>
        </div>

        {/* TAB 1: OVERVIEW & ANALYTICS */}
        {tab === 'overview' && (
          <div className="space-y-8">
            {/* Live All Google Sign-Ups Breakdown (Paid & Unpaid) */}
            <div className="bg-[#FFFFFF] border border-[#C9A24B]/50 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFD5] pb-3">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                    All Google Sign-Ups (Paid &amp; Unpaid)
                  </h2>
                  <p className="text-xs text-[#5E5850]">
                    Every verified Google account appears here immediately upon sign-in, whether
                    payment has been submitted or not.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('learners')}
                  className="px-4 py-2 text-xs font-semibold bg-[#0E1726] text-white hover:bg-[#1E3A5F] rounded-sm cursor-pointer whitespace-nowrap"
                >
                  Open 24h Learners Ledger
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
                <div className="p-3 bg-[#FAF8F4] border border-[#E5DFD5]">
                  <p className="text-[#5E5850]">Total Sign-Ups</p>
                  <p className="font-mono text-xl font-semibold text-[#0E1726] tabular-nums mt-0.5">
                    {learners.filter((l) => !l.isExemptAdmin).length}
                  </p>
                </div>
                <div className="p-3 bg-[#FAF8F4] border border-[#E5DFD5]">
                  <p className="text-[#5E5850]">Unpaid (24h Active)</p>
                  <p className="font-mono text-xl font-semibold text-[#8A611C] tabular-nums mt-0.5">
                    {learners.filter((l) => l.statusLabel === 'unpaid_active').length}
                  </p>
                </div>
                <div className="p-3 bg-[#FAF8F4] border border-[#E5DFD5]">
                  <p className="text-[#5E5850]">Payment Submitted</p>
                  <p className="font-mono text-xl font-semibold text-[#1E3A5F] tabular-nums mt-0.5">
                    {learners.filter((l) => l.statusLabel === 'pending_review').length}
                  </p>
                </div>
                <div className="p-3 bg-[#FAF8F4] border border-[#E5DFD5]">
                  <p className="text-[#5E5850]">Confirmed Paid</p>
                  <p className="font-mono text-xl font-semibold text-[#1E5631] tabular-nums mt-0.5">
                    {learners.filter((l) => l.statusLabel === 'confirmed').length}
                  </p>
                </div>
                <div className="p-3 bg-[#FAF8F4] border border-[#E5DFD5]">
                  <p className="text-[#5E5850]">Blocked (24h Unpaid)</p>
                  <p className="font-mono text-xl font-semibold text-[#8B261D] tabular-nums mt-0.5">
                    {learners.filter((l) => l.statusLabel === 'blocked').length}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[#E5DFD5] pb-3">
                  <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                    Track Distribution (Loaded Page)
                  </h2>
                  <span className="text-xs font-mono text-[#5E5850] tabular-nums">
                    n = {rows.length}
                  </span>
                </div>
                <div className="space-y-4">
                  {trackCounts.map((t) => (
                    <div key={t.name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#141311]">{t.name}</span>
                        <span className="font-mono text-[#8A611C] tabular-nums">{t.count}</span>
                      </div>
                      <div className="h-2 bg-[#F1EDE5] w-full">
                        <div
                          className="h-full bg-[#0E1726]"
                          style={{ width: `${(t.count / maxTrackCount) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[#E5DFD5] pb-3">
                  <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                    Global Regions &amp; Quick Actions
                  </h2>
                </div>
                {countryCounts.length === 0 ? (
                  <p className="text-xs text-[#5E5850]">
                    Country breakdowns populate automatically as contenders register.
                  </p>
                ) : (
                  <dl className="divide-y divide-[#E5DFD5] text-xs">
                    {countryCounts.map(([country, count]) => (
                      <div key={country} className="py-2.5 flex justify-between">
                        <dt className="text-[#141311] font-medium">{country}</dt>
                        <dd className="font-mono text-[#8A611C] tabular-nums">{count}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                <div className="pt-4 border-t border-[#E5DFD5] grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('pending_verification');
                      setTab('registrations');
                    }}
                    className="py-2.5 px-3 text-xs font-semibold bg-[#0E1726] text-white hover:bg-[#1E3A5F] rounded-sm cursor-pointer"
                  >
                    Review Pending UTRs
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCredentialStudio}
                    className="py-2.5 px-3 text-xs font-semibold border border-[#0E1726] text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
                  >
                    Issue Certificate
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('editions')}
                    className="py-2.5 px-3 text-xs font-semibold border border-[#D8CEBE] text-[#141311] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
                  >
                    Manage Editions
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportSafeCsv(
                        `nexathon-registrations-${selectedEditionId}.csv`,
                        ['ID', 'Name', 'Email', 'Mobile', 'Country', 'Institution', 'Track', 'Edition', 'UTR', 'Status', 'Score'],
                        rows.map((r) => [
                          r.id,
                          r.fullName,
                          r.email,
                          r.mobile,
                          r.country,
                          r.institution,
                          r.track,
                          r.edition,
                          r.utr,
                          r.paymentStatus,
                          r.score ?? '',
                        ])
                      )
                    }
                    className="py-2.5 px-3 text-xs font-semibold border border-[#D8CEBE] text-[#141311] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
                  >
                    Export CSV
                  </button>
                </div>
              </div>
            </div>

            {/* Recent Audit Activity */}
            <div className="bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5DFD5] pb-3">
                <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                  Recent Activity Trail
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('audit')}
                  className="text-xs font-semibold text-[#1E3A5F] hover:underline cursor-pointer"
                >
                  Open full audit log
                </button>
              </div>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#5E5850]">
                  Every sign-in, registration, verification decision, payout, and credential
                  action appears here once Firestore rules are deployed.
                </p>
              ) : (
                <ul className="divide-y divide-[#E5DFD5] text-xs">
                  {auditLogs.slice(0, 6).map((log) => (
                    <li
                      key={log.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <span className="font-mono text-[#8A611C]">{log.action}</span>
                        <span className="mx-2 text-[#D8CEBE]">·</span>
                        <span className="font-medium text-[#0E1726]">{log.actorEmail}</span>
                        <p className="text-[#5E5850]">{log.details}</p>
                      </div>
                      <span className="font-mono text-[#5E5850] whitespace-nowrap shrink-0 tabular-nums">
                        {formatDateTime(log.createdAtMs)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SCALABLE REGISTRATIONS TABLE */}
        {tab === 'registrations' && (
          <div className="bg-[#FFFFFF] border border-[#E5DFD5] p-5 sm:p-6 space-y-5">
            {/* Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E5DFD5] pb-5">
              <form onSubmit={handleExactSearch} className="flex items-center gap-2 flex-1 max-w-md">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Exact UTR, email, or record ID…"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-[#FAF8F4] border border-[#D8CEBE] rounded-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" /> Search
                </button>
                {searchActive && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      void loadRegistrationsFirstPage();
                    }}
                    className="text-xs text-[#5E5850] underline cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by payment status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as PaymentStatus | 'all')}
                  className="px-3 py-2 text-xs bg-[#FAF8F4] border border-[#D8CEBE] rounded-sm"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending_verification">Pending Review</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="flagged">Flagged</option>
                  <option value="rejected">Rejected</option>
                  <option value="refunded">Refunded</option>
                </select>

                <select
                  aria-label="Filter by track"
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value)}
                  className="px-3 py-2 text-xs bg-[#FAF8F4] border border-[#D8CEBE] rounded-sm"
                >
                  <option value="all">All Tracks</option>
                  {CHAMPIONSHIP_TRACKS.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.shortName}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    exportSafeCsv(
                      `nexathon-registrations-${selectedEditionId}.csv`,
                      ['ID', 'Name', 'Email', 'Mobile', 'Country', 'Institution', 'Track', 'Edition', 'UTR', 'Status', 'Score', 'Admin Note'],
                      rows.map((r) => [
                        r.id,
                        r.fullName,
                        r.email,
                        r.mobile,
                        r.country,
                        r.institution,
                        r.track,
                        r.edition,
                        r.utr,
                        r.paymentStatus,
                        r.score ?? '',
                        r.adminNote ?? '',
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#D8CEBE] text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            {/* Bulk Action Bar */}
            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#FAF8F4] border border-[#C9A24B]/50 text-xs">
                <span className="font-semibold text-[#0E1726]">
                  {selectedIds.size} selected
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleBulkStatus('confirmed')}
                    className="px-3 py-1.5 bg-[#1E5631] text-white font-semibold rounded-sm cursor-pointer"
                  >
                    Bulk Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkStatus('flagged')}
                    className="px-3 py-1.5 bg-[#8A611C] text-white font-semibold rounded-sm cursor-pointer"
                  >
                    Bulk Flag
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkStatus('rejected')}
                    className="px-3 py-1.5 bg-[#8B261D] text-white font-semibold rounded-sm cursor-pointer"
                  >
                    Bulk Reject
                  </button>
                </div>
              </div>
            )}

            {regNotice && (
              <p className="text-xs text-[#1E3A5F] bg-[#FAF8F4] border border-[#D8CEBE] px-4 py-2.5">
                {regNotice}
              </p>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5DFD5] text-[#5E5850]">
                    <th className="py-3 pr-3 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all loaded registrations"
                        checked={rows.length > 0 && selectedIds.size === rows.length}
                        onChange={toggleSelectAll}
                        className="accent-[#0E1726]"
                      />
                    </th>
                    <th className="py-3 pr-4 font-semibold">Contender</th>
                    <th className="py-3 pr-4 font-semibold">Region &amp; Track</th>
                    <th className="py-3 pr-4 font-semibold">UTR Reference</th>
                    <th className="py-3 pr-4 font-semibold">Status</th>
                    <th className="py-3 pr-4 font-semibold">Score</th>
                    <th className="py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD5]">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#5E5850]">
                        {regBusy
                          ? 'Loading paginated records…'
                          : 'No registrations match the current filters.'}
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#FAF8F4]/70">
                        <td className="py-3.5 pr-3 align-top">
                          <input
                            type="checkbox"
                            aria-label={`Select ${row.fullName}`}
                            checked={selectedIds.has(row.id)}
                            onChange={() => toggleSelectRow(row.id)}
                            className="accent-[#0E1726]"
                          />
                        </td>
                        <td className="py-3.5 pr-4 align-top">
                          <p className="font-semibold text-[#0E1726]">{row.fullName}</p>
                          <p className="font-mono text-[#5E5850] mt-0.5">{row.email}</p>
                          <p className="font-mono text-[#5E5850]">{row.mobile}</p>
                        </td>
                        <td className="py-3.5 pr-4 align-top">
                          <p className="text-[#141311] font-medium">{row.track}</p>
                          <p className="text-[#5E5850] mt-0.5">
                            {row.country} · {row.edition}
                          </p>
                          {row.institution && (
                            <p className="text-[#5E5850]">{row.institution}</p>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 align-top font-mono text-[#0E1726]">
                          <p>{row.utr}</p>
                          <p className="text-[11px] text-[#5E5850] tabular-nums">
                            {formatDateTime(row.submittedAtMs)}
                          </p>
                          {row.receiptNumber && (
                            <p className="text-[11px] text-[#1E5631] mt-0.5">
                              {row.receiptNumber}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 align-top">
                          <span
                            className={`font-semibold ${
                              row.paymentStatus === 'confirmed'
                                ? 'text-[#1E5631]'
                                : row.paymentStatus === 'rejected'
                                ? 'text-[#8B261D]'
                                : 'text-[#8A611C]'
                            }`}
                          >
                            {STATUS_LABELS[row.paymentStatus]}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4 align-top font-mono tabular-nums text-[#0E1726]">
                          {row.score || '—'}
                        </td>
                        <td className="py-3.5 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {row.paymentStatus !== 'confirmed' ? (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(row, 'confirmed')}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-[#1E5631] text-white rounded-sm cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void downloadPaymentReceiptPdf(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                Receipt
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRow(row);
                                setEditNote(row.adminNote ?? '');
                                setEditScore(row.score ?? '');
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold border border-[#D8CEBE] text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
                            >
                              Review
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {hasMore && !searchActive && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => void loadMoreRegistrations()}
                  disabled={regBusy}
                  className="px-5 py-2.5 text-xs font-semibold border border-[#0E1726] text-[#0E1726] hover:bg-[#0E1726] hover:text-white transition-colors rounded-sm cursor-pointer disabled:opacity-50"
                >
                  {regBusy ? 'Loading…' : 'Load Next 50 Registrations'}
                </button>
              </div>
            )}

            {/* Inline Review Drawer / Modal */}
            {editingRow && (
              <div
                className="fixed inset-0 z-50 bg-[#0E1726]/70 flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
              >
                <div className="bg-[#FFFFFF] border border-[#D8CEBE] max-w-md w-full p-6 space-y-4">
                  <div className="border-b border-[#E5DFD5] pb-3">
                    <h3 className="font-serif text-2xl font-semibold text-[#0E1726]">
                      {editingRow.fullName}
                    </h3>
                    <p className="text-xs font-mono text-[#5E5850]">
                      UTR: {editingRow.utr} · {editingRow.edition}
                    </p>
                    <p className="text-[11px] text-[#5E5850] mt-1">
                      Screenshot: {editingRow.receiptFileName || 'None attached (optional)'}
                      {editingRow.receiptNumber ? ` · Receipt: ${editingRow.receiptNumber}` : ''}
                    </p>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Score (optional)</label>
                      <input
                        type="text"
                        value={editScore}
                        onChange={(e) => setEditScore(e.target.value)}
                        placeholder="e.g. 92 / 100"
                        className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Admin note</label>
                      <textarea
                        rows={3}
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        placeholder="Verification note, bank match confirmation, or integrity reason"
                        className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await handleStatusChange(editingRow, 'confirmed', editNote, editScore);
                        setEditingRow(null);
                      }}
                      className="px-3 py-2 text-xs font-semibold bg-[#1E5631] text-white rounded-sm cursor-pointer"
                    >
                      Confirm &amp; Save
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await handleStatusChange(editingRow, 'flagged', editNote, editScore);
                        setEditingRow(null);
                      }}
                      className="px-3 py-2 text-xs font-semibold bg-[#8A611C] text-white rounded-sm cursor-pointer"
                    >
                      Flag
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await handleStatusChange(editingRow, 'rejected', editNote, editScore);
                        setEditingRow(null);
                      }}
                      className="px-3 py-2 text-xs font-semibold bg-[#8B261D] text-white rounded-sm cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await handleStatusChange(editingRow, 'refunded', editNote, editScore);
                        setEditingRow(null);
                      }}
                      className="px-3 py-2 text-xs font-semibold border border-[#D8CEBE] rounded-sm cursor-pointer"
                    >
                      Refunded
                    </button>
                    {editingRow.paymentStatus === 'rejected' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const released = await releaseUtrClaimAdmin(adminUser, editingRow.utr, {
                            uid: editingRow.uid,
                            email: editingRow.email,
                            edition: editingRow.edition,
                          });
                          setRegNotice(
                            released
                              ? `Released UTR claim ${editingRow.utr} and notified participant to resubmit a valid reference.`
                              : `Could not release UTR claim ${editingRow.utr}.`
                          );
                          if (released) onRefreshNotifications?.();
                          setEditingRow(null);
                        }}
                        className="px-3 py-2 text-xs font-semibold border border-[#8B261D]/40 text-[#8B261D] rounded-sm cursor-pointer"
                      >
                        Release UTR
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingRow(null)}
                      className="ml-auto px-3 py-2 text-xs text-[#5E5850] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2B: 24-HOUR LEARNERS, AUTO-BLOCK SWEEP & ALERTS */}
        {tab === 'learners' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: Admin Alert Inbox with live Test Notification */}
              <div className="lg:col-span-7">
                <NotificationsCenter
                  notifications={notifications}
                  isAdmin
                  onMarkRead={onMarkRead}
                  onMarkAllRead={onMarkAllRead}
                  onSendTest={onSendTestNotification}
                  onRefresh={onRefreshNotifications}
                  testBusy={testBusy}
                />
              </div>

              {/* Right: Send Custom Text Notification Composer */}
              <form
                onSubmit={handleSendCustomNotification}
                className="lg:col-span-5 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4"
              >
                <div className="border-b border-[#E5DFD5] pb-3">
                  <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                    Send In-App Text Alert
                  </h2>
                  <p className="text-xs text-[#5E5850] mt-1">
                    Dispatch instant in-app reminders or test alerts to Admin, one learner,
                    or all signed-up learners.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Recipient</label>
                  <select
                    value={notifTarget}
                    onChange={(e) => setNotifTarget(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#D8CEBE] rounded-sm"
                  >
                    <option value="ADMIN">Admin Inbox ({adminUser.email})</option>
                    <option value="ALL_LEARNERS">
                      All Learners ({learners.filter((l) => !l.isExemptAdmin).length})
                    </option>
                    {learners
                      .filter((l) => !l.isExemptAdmin)
                      .map((l) => (
                        <option key={l.uid} value={l.uid}>
                          {l.displayName} ({l.email})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Headline</label>
                  <input
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder="e.g. Payment Deadline Reminder"
                    className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Message</label>
                  <textarea
                    required
                    rows={3}
                    value={notifBody}
                    onChange={(e) => setNotifBody(e.target.value)}
                    placeholder="Complete ₹199 UPI payment to 9873152277@PTSBI within 24 hours..."
                    className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={notifSending}
                  className="w-full py-2.5 text-xs font-semibold bg-[#0E1726] text-white hover:bg-[#1E3A5F] rounded-sm cursor-pointer disabled:opacity-60"
                >
                  {notifSending ? 'Sending…' : 'Send Text Notification'}
                </button>
              </form>
            </div>

            {/* 24-Hour Compliance & Auto-Block Ledger */}
            <div className="bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5DFD5] pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                    24-Hour Payment Standing Ledger
                  </h2>
                  <p className="text-xs text-[#5E5850]">
                    Unpaid learners receive automatic 12h, 6h, and 1h reminders and are
                    permanently blocked after 24 hours of sign-up.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter learners by standing"
                    value={learnerFilter}
                    onChange={(e) =>
                      setLearnerFilter(
                        e.target.value as 'all' | LearnerStanding['statusLabel']
                      )
                    }
                    className="px-3 py-2 text-xs bg-[#FAF8F4] border border-[#D8CEBE] rounded-sm"
                  >
                    <option value="all">All Learners ({learners.length})</option>
                    <option value="unpaid_active">Unpaid (24h Window Active)</option>
                    <option value="blocked">Permanently Blocked</option>
                    <option value="pending_review">Payment Submitted</option>
                    <option value="confirmed">Confirmed Paid</option>
                  </select>

                  <button
                    type="button"
                    disabled={sweepBusy}
                    onClick={() => void handleRun24hSweep()}
                    className="px-4 py-2 text-xs font-semibold bg-[#8B261D] text-white rounded-sm cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    {sweepBusy ? 'Sweeping…' : 'Run 24h Auto-Block Sweep'}
                  </button>
                </div>
              </div>

              {learnerNotice && (
                <p className="text-xs text-[#1E3A5F] bg-[#FAF8F4] border border-[#D8CEBE] px-4 py-2.5">
                  {learnerNotice}
                </p>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5DFD5] text-[#5E5850]">
                      <th className="py-3 pr-4 font-semibold">Learner</th>
                      <th className="py-3 pr-4 font-semibold">Signed Up (IST)</th>
                      <th className="py-3 pr-4 font-semibold">24h Deadline</th>
                      <th className="py-3 pr-4 font-semibold">Standing</th>
                      <th className="py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD5]">
                    {filteredLearners.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#5E5850]">
                          No learner records match this standing filter yet.
                        </td>
                      </tr>
                    ) : (
                      filteredLearners.map((l) => {
                        const liveRemaining = Math.max(0, l.paymentDeadlineMs - nowTick);
                        return (
                          <tr key={l.uid} className="hover:bg-[#FAF8F4]/70">
                            <td className="py-3.5 pr-4 align-top">
                              <p className="font-semibold text-[#0E1726]">{l.displayName}</p>
                              <p className="font-mono text-[#5E5850]">{l.email}</p>
                            </td>
                            <td className="py-3.5 pr-4 align-top font-mono tabular-nums text-[#5E5850]">
                              {formatDateTime(l.signupAtMs)}
                            </td>
                            <td className="py-3.5 pr-4 align-top font-mono tabular-nums">
                              {l.statusLabel === 'unpaid_active' ? (
                                <span className="text-[#8A611C] font-medium">
                                  {formatCountdown(liveRemaining)} left
                                </span>
                              ) : (
                                <span className="text-[#5E5850]">
                                  {formatDateTime(l.paymentDeadlineMs)}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 pr-4 align-top font-semibold">
                              <span
                                className={
                                  l.statusLabel === 'blocked'
                                    ? 'text-[#8B261D]'
                                    : l.statusLabel === 'confirmed'
                                    ? 'text-[#1E5631]'
                                    : l.statusLabel === 'pending_review'
                                    ? 'text-[#1E3A5F]'
                                    : l.statusLabel === 'admin'
                                    ? 'text-[#0E1726]'
                                    : 'text-[#8A611C]'
                                }
                              >
                                {l.statusLabel.replace('_', ' ').toUpperCase()}
                              </span>
                            </td>
                            <td className="py-3.5 align-top text-right whitespace-nowrap">
                              {l.isExemptAdmin ? (
                                <span className="text-[#5E5850]">Exempt</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleLearnerBlock(l)}
                                  className={`px-3 py-1.5 text-[11px] font-semibold rounded-sm cursor-pointer ${
                                    l.blocked
                                      ? 'border border-[#1E5631] text-[#1E5631]'
                                      : 'border border-[#8B261D] text-[#8B261D]'
                                  }`}
                                >
                                  {l.blocked ? 'Reinstate' : 'Block Permanently'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MONTHLY GLOBAL EDITIONS */}
        {tab === 'editions' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleCreateEdition}
              className="lg:col-span-5 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4"
            >
              <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                Launch Monthly Edition
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Edition Name</label>
                  <input
                    required
                    value={newEdName}
                    onChange={(e) => setNewEdName(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Month Label</label>
                  <input
                    required
                    value={newEdMonth}
                    onChange={(e) => setNewEdMonth(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Open Date</label>
                  <input
                    type="date"
                    required
                    value={newEdOpenDate}
                    onChange={(e) => setNewEdOpenDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Close Date</label>
                  <input
                    type="date"
                    required
                    value={newEdCloseDate}
                    onChange={(e) => setNewEdCloseDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Exam Date</label>
                  <input
                    type="date"
                    required
                    value={newEdExamDate}
                    onChange={(e) => setNewEdExamDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Max Capacity</label>
                  <input
                    type="number"
                    min={100}
                    max={50000}
                    required
                    value={newEdCap}
                    onChange={(e) => setNewEdCap(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Prize (₹)</label>
                  <input
                    type="number"
                    required
                    value={newEdPrize}
                    onChange={(e) => setNewEdPrize(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Entry Fee (₹)</label>
                  <input
                    type="number"
                    required
                    value={newEdFee}
                    onChange={(e) => setNewEdFee(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold bg-[#0E1726] text-white hover:bg-[#1E3A5F] rounded-sm cursor-pointer"
              >
                Save &amp; Publish Edition
              </button>
            </form>

            <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4">
              <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                Scheduled Global Editions
              </h2>
              <div className="divide-y divide-[#E5DFD5]">
                {editions.map((ed) => (
                  <div
                    key={ed.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="font-semibold text-[#0E1726]">
                        {ed.name} · <span className="font-normal text-[#5E5850]">{ed.monthLabel}</span>
                      </p>
                      <p className="text-xs font-mono text-[#5E5850] tabular-nums">
                        Exam {ed.examDate} · Cap {ed.maxCapacity.toLocaleString()} · Prize ₹
                        {ed.prizeAmount.toLocaleString('en-IN')} · Fee ₹{ed.entryFee}
                      </p>
                    </div>
                    <select
                      aria-label={`Change status for ${ed.name}`}
                      value={ed.status}
                      onChange={(e) =>
                        void handleToggleEditionStatus(
                          ed,
                          e.target.value as EditionRecord['status']
                        )
                      }
                      className="px-3 py-1.5 text-xs font-mono border border-[#D8CEBE] bg-[#FAF8F4] rounded-sm"
                    >
                      <option value="draft">Draft</option>
                      <option value="open">Open</option>
                      <option value="locked">Maintenance Locked</option>
                      <option value="closed">Closed</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CREDENTIALS REGISTRY */}
        {tab === 'credentials' && (
          <div className="bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DFD5] pb-4">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                  Issued Certificates &amp; LOR Register
                </h2>
                <p className="text-xs text-[#5E5850]">
                  Revoke or reinstate any QR-verifiable credential immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCredentialStudio}
                className="px-4 py-2 text-xs font-semibold bg-[#0E1726] text-white hover:bg-[#1E3A5F] rounded-sm cursor-pointer"
              >
                Open Issuance Studio
              </button>
            </div>
            {credentials.length === 0 ? (
              <p className="text-xs text-[#5E5850]">
                No cloud-issued certificates recorded yet. Issue your first winner charter in
                the studio.
              </p>
            ) : (
              <div className="divide-y divide-[#E5DFD5] text-xs">
                {credentials.map((c) => (
                  <div
                    key={c.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-[#0E1726]">
                        {c.name} · <span className="font-mono text-[#8A611C]">{c.id}</span>
                      </p>
                      <p className="text-[#5E5850]">
                        {c.edition} · {c.track} · Score {c.score} · Standing:{' '}
                        <strong
                          className={c.status === 'valid' ? 'text-[#1E5631]' : 'text-[#8B261D]'}
                        >
                          {c.status.toUpperCase()}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyVerifyUrl(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D8CEBE] rounded-sm cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        {copiedId === c.id ? 'Copied' : 'Copy Link'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = c.status === 'valid' ? 'revoked' : 'valid';
                          const ok = await setRecognitionStatusAdmin(adminUser, c.id, next);
                          if (ok) {
                            setCredentials((prev) =>
                              prev.map((item) =>
                                item.id === c.id ? { ...item, status: next } : item
                              )
                            );
                            onRefreshNotifications?.();
                          }
                        }}
                        className="px-2.5 py-1.5 border border-[#D8CEBE] text-[#8B261D] rounded-sm cursor-pointer"
                      >
                        {c.status === 'valid' ? 'Revoke' : 'Reinstate'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: PRIZE PAYOUT LEDGER */}
        {tab === 'payouts' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleRecordPayout}
              className="lg:col-span-5 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4"
            >
              <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                Record ₹11,000 Payout
              </h2>
              <input
                required
                placeholder="Edition (e.g. NEXATHON 1.0)"
                value={payEdition}
                onChange={(e) => setPayEdition(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
              />
              <input
                required
                placeholder="Winner full name"
                value={payName}
                onChange={(e) => setPayName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
              />
              <input
                required
                type="email"
                placeholder="Winner Google email"
                value={payEmail}
                onChange={(e) => setPayEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Winner UPI ID"
                  value={payUpi}
                  onChange={(e) => setPayUpi(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                />
                <input
                  required
                  type="number"
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Disbursement UTR"
                  value={payUtr}
                  onChange={(e) => setPayUtr(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                />
                <select
                  value={payStatus}
                  onChange={(e) => setPayStatus(e.target.value as PayoutRecord['status'])}
                  className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="disbursed">Disbursed</option>
                  <option value="held">Held for Review</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer"
              >
                Save Payout Record
              </button>
            </form>

            <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5DFD5] pb-3">
                <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                  Disbursement History
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    exportSafeCsv(
                      'nexathon-prize-payouts.csv',
                      ['Edition', 'Winner', 'Email', 'UPI', 'Amount', 'UTR', 'Status'],
                      payouts.map((p) => [
                        p.edition,
                        p.winnerName,
                        p.winnerEmail,
                        p.upiId,
                        p.amount,
                        p.payoutUtr,
                        p.status,
                      ])
                    )
                  }
                  className="text-xs font-semibold text-[#1E3A5F] hover:underline cursor-pointer"
                >
                  Export CSV
                </button>
              </div>
              {payouts.length === 0 ? (
                <p className="text-xs text-[#5E5850]">No winner payouts recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#E5DFD5] text-xs">
                  {payouts.map((p) => (
                    <div key={p.id} className="py-3 flex justify-between gap-4">
                      <div>
                        <p className="font-semibold text-[#0E1726]">
                          {p.edition} · {p.winnerName}
                        </p>
                        <p className="font-mono text-[#5E5850]">
                          {p.upiId} · UTR: {p.payoutUtr || 'Pending'}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        <p className="text-[#8A611C] font-medium">
                          ₹{p.amount.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[#5E5850] uppercase text-[10px]">{p.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: ANNOUNCEMENTS */}
        {tab === 'announcements' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handlePostAnnouncement}
              className="lg:col-span-5 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4"
            >
              <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                Broadcast Bulletin
              </h2>
              <input
                required
                placeholder="Headline (e.g. Exam Instructions Released)"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
              />
              <textarea
                required
                rows={4}
                placeholder="Message for registered contenders…"
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
              />
              <select
                value={annAudience}
                onChange={(e) => setAnnAudience(e.target.value as AnnouncementRecord['audience'])}
                className="w-full px-3 py-2 text-xs border border-[#D8CEBE] rounded-sm"
              >
                <option value="all">All Participants</option>
                <option value="confirmed">Confirmed Seats Only</option>
                <option value="pending">Pending UTR Verification</option>
              </select>
              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer"
              >
                Publish Announcement
              </button>
            </form>

            <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4">
              <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                Published Notices
              </h2>
              {announcements.length === 0 ? (
                <p className="text-xs text-[#5E5850]">No announcements published yet.</p>
              ) : (
                <ul className="divide-y divide-[#E5DFD5] text-xs">
                  {announcements.map((a) => (
                    <li key={a.id} className="py-4 flex justify-between gap-4">
                      <div className="space-y-1">
                        <p className="font-semibold text-[#0E1726]">{a.title}</p>
                        <p className="text-[#5E5850] leading-relaxed">{a.message}</p>
                        <p className="font-mono text-[10px] text-[#8A611C]">
                          Audience: {a.audience} · {formatDateTime(a.createdAtMs)}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${a.title}`}
                        onClick={async () => {
                          const ok = await deleteAnnouncementAdmin(adminUser, a.id);
                          if (ok) {
                            setAnnouncements((prev) => prev.filter((item) => item.id !== a.id));
                          }
                        }}
                        className="text-[#8B261D] hover:opacity-70 p-1 cursor-pointer shrink-0 self-start"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* TAB 7: AUDIT LOG */}
        {tab === 'audit' && (
          <div className="bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFD5] pb-4">
              <h2 className="font-serif text-2xl font-semibold text-[#0E1726]">
                Complete Activity &amp; Audit Log
              </h2>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter action, email, details…"
                  className="px-3 py-1.5 text-xs font-mono border border-[#D8CEBE] rounded-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    exportSafeCsv(
                      'nexathon-audit-log.csv',
                      ['Timestamp', 'Action', 'Role', 'Actor', 'Target', 'Details'],
                      filteredLogs.map((l) => [
                        formatDateTime(l.createdAtMs),
                        l.action,
                        l.actorRole,
                        l.actorEmail,
                        l.target,
                        l.details,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#D8CEBE] rounded-sm cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>
            {filteredLogs.length === 0 ? (
              <p className="text-xs text-[#5E5850]">No audit entries recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E5DFD5] text-xs">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <p>
                        <CheckCircle2 className="inline w-3.5 h-3.5 text-[#1E3A5F] mr-1.5 -mt-0.5" />
                        <span className="font-mono font-medium text-[#8A611C]">
                          {log.action}
                        </span>
                        <span className="mx-2 text-[#D8CEBE]">·</span>
                        <span className="font-medium text-[#0E1726]">{log.actorEmail}</span>
                        <span className="ml-2 text-[#5E5850]">({log.actorRole})</span>
                      </p>
                      <p className="text-[#5E5850] pl-5">{log.details}</p>
                    </div>
                    <span className="font-mono text-[#5E5850] tabular-nums shrink-0">
                      {formatDateTime(log.createdAtMs)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
