import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  Bell,
  Check,
  Copy,
  CreditCard,
  Download,
  Home,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Search,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  CHAMPIONSHIP_CONFIG,
  CHAMPIONSHIP_TRACKS,
  OFFICIAL_BADGES,
  SPECIMEN_CREDENTIALS,
  type CredentialRecord,
  type EditionRecord,
  type ISTStatus,
  type OfficialBadge,
} from '../data/championship';
import {
  CertificateArtifact,
  DigitalBadgeArtifact,
  LetterOfRecognitionArtifact,
  type BaseAccountSession,
} from '../domain/NexathonOOP';
import {
  downloadBadgePng,
  downloadCertificatePdf,
  downloadCertificatePng,
  downloadLorPdf,
  downloadPaymentReceiptPdf,
} from '../lib/exporters';
import {
  fetchUserRegistrations,
  lookupRecognitionFromFirebase,
  submitRegistrationToFirebase,
  type RegistrationRecord,
} from '../lib/firebase';
import {
  formatCountdown,
  notifyAdminPaymentSubmitted,
  type InAppNotification,
  type LearnerStanding,
} from '../lib/lifecycle';
import { validateUtr } from '../lib/utr';
import { NotificationsCenter } from './NotificationsCenter';
import { OfficialBadgeMark } from './OfficialBadgeMark';
import { PWAInstallButton } from './PWAInstallButton';

type MobileTab = 'home' | 'register' | 'vault' | 'alerts' | 'verify';

interface MobileAppViewProps {
  currentUser: User | null;
  session: BaseAccountSession;
  issuedCredentials: CredentialRecord[];
  standing: LearnerStanding | null;
  istStatus: ISTStatus;
  editions: EditionRecord[];
  notifications: InAppNotification[];
  authBusy: boolean;
  authNotice: string;
  onGoogleSignIn: () => Promise<void>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSendTestNotification: () => void;
  onSwitchToDesktop: () => void;
  onOpenAdminDashboard: () => void;
  onRefreshStanding: () => void;
  onLogOff: () => void;
  testBusy: boolean;
  isAdmin: boolean;
}

export function MobileAppView({
  currentUser,
  session,
  issuedCredentials,
  standing,
  istStatus,
  editions,
  notifications,
  authBusy,
  authNotice,
  onGoogleSignIn,
  onMarkRead,
  onMarkAllRead,
  onSendTestNotification,
  onSwitchToDesktop,
  onOpenAdminDashboard,
  onRefreshStanding,
  onLogOff,
  testBusy,
  isAdmin,
}: MobileAppViewProps) {
  const [tab, setTab] = useState<MobileTab>('home');
  const [eyeNight, setEyeNight] = useState(false);

  // Registration quick form state
  const openEdition = editions.find((e) => e.status === 'open') ?? editions[0];
  const [name, setName] = useState(currentUser?.displayName ?? '');
  const [mobile, setMobile] = useState('');
  const [track, setTrack] = useState(CHAMPIONSHIP_TRACKS[0].name);
  const [utr, setUtr] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [regMsg, setRegMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [qrFailed, setQrFailed] = useState(false);

  // Verify lookup state
  const [verifyId, setVerifyId] = useState(SPECIMEN_CREDENTIALS[0].id);
  const [verifyResult, setVerifyResult] = useState<CredentialRecord | null>(null);
  const [verifyChecked, setVerifyChecked] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [vaultBusyId, setVaultBusyId] = useState<string | null>(null);
  const [myRegistrations, setMyRegistrations] = useState<RegistrationRecord[]>([]);

  useEffect(() => {
    if (!currentUser) {
      setMyRegistrations([]);
      return;
    }
    void fetchUserRegistrations(currentUser.uid).then(setMyRegistrations);
  }, [currentUser]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMobileBadgeDownload = async (
    badge: OfficialBadge,
    matchingIssued?: CredentialRecord
  ) => {
    const artifact = new DigitalBadgeArtifact(badge, matchingIssued);
    if (!artifact.isUnlockedFor(session, issuedCredentials)) return;
    setVaultBusyId(`badge-${badge.id}`);
    try {
      await downloadBadgePng(
        badge,
        matchingIssued?.issuedAtDisplay ?? `${istStatus.formattedClock} IST`
      );
    } finally {
      setVaultBusyId(null);
    }
  };

  const handleMobileCredentialDownload = async (
    record: CredentialRecord,
    format: 'png' | 'pdf' | 'lor'
  ) => {
    const artifact =
      format === 'lor'
        ? new LetterOfRecognitionArtifact(record)
        : new CertificateArtifact(record);
    if (!artifact.isUnlockedFor(session, issuedCredentials)) return;
    setVaultBusyId(`${record.id}-${format}`);
    try {
      if (format === 'png') await downloadCertificatePng(record);
      else if (format === 'pdf') await downloadCertificatePdf(record);
      else await downloadLorPdf(record);
    } finally {
      setVaultBusyId(null);
    }
  };

  // Eye-friendly palette variables
  const bgCls = eyeNight ? 'bg-[#141B24] text-[#EAE5DC]' : 'bg-[#FAF6EE] text-[#1F2937]';
  const cardCls = eyeNight
    ? 'bg-[#1D2736] border-[#2C394D]'
    : 'bg-[#FFFFFF] border-[#E3DBCC]';
  const mutedCls = eyeNight ? 'text-[#B5C0CE]' : 'text-[#5A534A]';
  const inputCls = eyeNight
    ? 'w-full min-h-[46px] px-3.5 rounded-xl bg-[#141B24] border border-[#324156] text-[#EAE5DC] text-base'
    : 'w-full min-h-[46px] px-3.5 rounded-xl bg-[#FAF6EE] border border-[#D8CEBE] text-[#1F2937] text-base';

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(CHAMPIONSHIP_CONFIG.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      setCopiedUpi(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegMsg(null);
    if (!currentUser) {
      setRegMsg({ ok: false, text: 'Please sign in with Google first.' });
      return;
    }
    if (!accepted) {
      setRegMsg({ ok: false, text: 'Please accept competition rules first.' });
      return;
    }
    const utrCheck = validateUtr(utr);
    if (!utrCheck.valid) {
      setRegMsg({
        ok: false,
        text: utrCheck.reason ?? 'Enter a valid 12-digit UPI UTR reference.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitRegistrationToFirebase(currentUser, {
        fullName: (name || currentUser.displayName || currentUser.email?.split('@')[0] || 'Participant').trim(),
        mobile: mobile.trim(),
        country: 'India',
        institution: '',
        track,
        educationLevel: 'College / University',
        utr: utrCheck.normalized,
        editionId: openEdition?.id ?? 'nexathon-2027-01',
        edition: openEdition?.name ?? CHAMPIONSHIP_CONFIG.edition,
        fee: openEdition?.entryFee ?? CHAMPIONSHIP_CONFIG.registrationFee,
        email: currentUser.email ?? '',
      });
      if (res.error) {
        setRegMsg({ ok: false, text: res.error });
      } else {
        await notifyAdminPaymentSubmitted(
          currentUser,
          openEdition?.name ?? CHAMPIONSHIP_CONFIG.edition,
          utrCheck.normalized
        );
        setRegMsg({
          ok: true,
          text: `Payment reference ${utrCheck.normalized} submitted (no screenshot required). Your 24-hour auto-block timer is paused pending Admin verification.`,
        });
        setUtr('');
        void fetchUserRegistrations(currentUser.uid).then(setMyRegistrations);
        onRefreshStanding();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyId.trim()) return;
    setVerifyBusy(true);
    setVerifyChecked(false);
    try {
      const fb = await lookupRecognitionFromFirebase(verifyId.trim());
      if (fb) {
        setVerifyResult(fb);
      } else {
        const spec = SPECIMEN_CREDENTIALS.find(
          (c) => c.id.toLowerCase() === verifyId.trim().toLowerCase()
        );
        setVerifyResult(spec ?? null);
      }
    } finally {
      setVerifyBusy(false);
      setVerifyChecked(true);
    }
  };

  return (
    <div className={`min-h-screen w-full max-w-full overflow-x-clip flex flex-col ${bgCls}`}>
      {/* Compact Sticky Mobile Top Bar (~54px) */}
      <header
        className={`sticky top-0 z-30 h-14 pt-safe px-4 flex items-center justify-between gap-2 border-b backdrop-blur-md ${
          eyeNight
            ? 'bg-[#141B24]/95 border-[#2C394D]'
            : 'bg-[#FAF6EE]/95 border-[#E3DBCC]'
        }`}
      >
        <div className="min-w-0 flex items-center gap-2">
          <img
            src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
            alt="SarlaYash Blessings official seal"
            className="w-8 h-8 rounded-full object-contain shrink-0"
          />
          <span className="font-serif text-xl font-bold tracking-wide truncate">
            NEXATHON
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={eyeNight ? 'Switch to warm light theme' : 'Switch to soft night theme'}
            onClick={() => setEyeNight((prev) => !prev)}
            className="w-11 h-11 inline-flex items-center justify-center rounded-xl cursor-pointer"
          >
            {eyeNight ? <Sun className="w-5 h-5 text-[#E8CE82]" /> : <Moon className="w-5 h-5" />}
          </button>

          <button
            type="button"
            aria-label="Switch to full desktop website"
            onClick={onSwitchToDesktop}
            className="w-11 h-11 inline-flex items-center justify-center rounded-xl cursor-pointer"
          >
            <Monitor className="w-5 h-5" />
          </button>

          {currentUser && (
            <button
              type="button"
              aria-label="Log off"
              onClick={onLogOff}
              className="w-11 h-11 inline-flex items-center justify-center rounded-xl cursor-pointer"
            >
              <LogOut className="w-5 h-5" />
            </button>
          )}
        </div>
      </header>

      {/* Main Scrollable Area — generous bottom padding so nothing ever hides under bottom nav */}
      <main className="flex-1 w-full px-4 pt-4 pb-24 space-y-4">
        {/* Global 24h countdown alert (for signed-in unpaid learners) */}
        {standing && standing.statusLabel === 'unpaid_active' && (
          <div className="bg-[#FFF4E5] text-[#663C00] border border-[#E6B87A] rounded-2xl p-4 space-y-1">
            <p className="text-xs font-semibold">24-Hour Payment Window Active</p>
            <p className="font-mono text-lg font-medium tabular-nums">
              {formatCountdown(standing.remainingMs)} remaining
            </p>
            <p className="text-xs leading-relaxed">
              Complete {CHAMPIONSHIP_CONFIG.registrationFeeFormatted} UPI payment before the
              timer ends to avoid permanent account blocking.
            </p>
          </div>
        )}

        {tab === 'home' && (
          <div className="space-y-4">
            {/* Prestige Mobile Hero Card */}
            <div className="bg-[#0E1726] text-[#FAF6EE] rounded-2xl p-5 space-y-4 border border-[#C9A24B]/35">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-[11px] font-mono text-[#E8CE82] tracking-wider">
                    MONTHLY CHAMPIONSHIP
                  </p>
                  <h1 className="font-serif text-3xl font-semibold leading-tight text-white">
                    {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} Every Month
                  </h1>
                  <p className="text-xs text-[#D9CFC0]">
                    SarlaYash Blessings · Powered By Kapil
                  </p>
                </div>
                <img
                  src={CHAMPIONSHIP_CONFIG.assets.goldSeal}
                  alt="NEXATHON seal"
                  className="w-14 h-14 rounded-full object-cover border-2 border-[#E8CE82] shrink-0"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/15 text-xs">
                <div>
                  <p className="text-[#C9C0B1]">Next Sitting</p>
                  <p className="font-mono text-sm text-white mt-0.5 tabular-nums">
                    {openEdition?.examDate ?? CHAMPIONSHIP_CONFIG.editionDateIso}
                  </p>
                </div>
                <div>
                  <p className="text-[#C9C0B1]">Entry Fee</p>
                  <p className="font-mono text-sm text-[#E8CE82] mt-0.5 tabular-nums">
                    ₹{openEdition?.entryFee ?? CHAMPIONSHIP_CONFIG.registrationFee}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTab('register')}
                  className="flex-1 min-h-[46px] px-4 text-sm font-semibold bg-[#E8CE82] text-[#0E1726] rounded-xl cursor-pointer whitespace-nowrap"
                >
                  Register &amp; Pay
                </button>
                <PWAInstallButton compact darkSurface />
              </div>
            </div>

            {/* Account Card */}
            <div className={`border rounded-2xl p-4 space-y-3 ${cardCls}`}>
              {currentUser ? (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {currentUser.displayName ?? 'Verified Learner'}
                      </p>
                      <p className={`text-xs font-mono truncate ${mutedCls}`}>
                        {currentUser.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onLogOff}
                      className="min-h-[40px] px-3 text-xs font-semibold rounded-lg border border-current/20 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Log Off
                    </button>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAdminDashboard}
                      className="w-full min-h-[46px] text-sm font-semibold bg-[#0E1726] text-white rounded-xl cursor-pointer"
                    >
                      Open Admin Command Center
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm font-semibold">Google-Only Learner Access</p>
                  <p className={`text-xs leading-relaxed ${mutedCls}`}>
                    Sign in with Google to receive alerts, track your 24-hour window, and
                    submit your ₹199 UPI reference.
                  </p>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void onGoogleSignIn()}
                    className="w-full min-h-[46px] text-sm font-semibold bg-[#0E1726] text-white rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {authBusy ? 'Connecting…' : 'Continue with Google'}
                  </button>
                  {authNotice && (
                    <p className="text-xs leading-relaxed text-[#8B261D]">{authNotice}</p>
                  )}
                </div>
              )}
            </div>

            {/* Live IST Window Summary */}
            <div className={`border rounded-2xl p-4 space-y-1.5 ${cardCls}`}>
              <p className={`text-xs ${mutedCls}`}>Live Schedule (IST)</p>
              <p className="font-mono text-sm font-medium tabular-nums">
                {istStatus.formattedClock}
              </p>
              <p className="text-xs font-semibold text-[#1E3A5F]">{istStatus.statusLabel}</p>
            </div>
          </div>
        )}

        {tab === 'register' && (
          <div className="space-y-4">
            {/* Compact Mobile UPI Card */}
            <div className="bg-[#0E1726] text-white rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono text-[#E8CE82]">UPI PAYMENT ID</p>
                  <p className="font-mono text-sm truncate">{CHAMPIONSHIP_CONFIG.upiId}</p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="min-h-[44px] px-3.5 text-xs font-semibold border border-[#E8CE82]/60 text-[#E8CE82] rounded-xl inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedUpi ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedUpi ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-24 h-24 bg-white rounded-xl p-1 shrink-0 flex items-center justify-center">
                  {!qrFailed ? (
                    <img
                      src={CHAMPIONSHIP_CONFIG.upiQrPath}
                      alt="UPI QR"
                      onError={() => setQrFailed(true)}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] font-mono text-[#0E1726] text-center">
                      Use UPI ID
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[#D9CFC0]">
                  Pay <strong>{CHAMPIONSHIP_CONFIG.registrationFeeFormatted}</strong> via any
                  UPI app and submit the UTR below within 24 hours of sign-up.
                </p>
              </div>
            </div>

            {!currentUser ? (
              <div className={`border rounded-2xl p-5 space-y-3 ${cardCls}`}>
                <p className="text-sm font-semibold">Google Sign-In Required</p>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void onGoogleSignIn()}
                  className="w-full min-h-[46px] text-sm font-semibold bg-[#0E1726] text-white rounded-xl cursor-pointer"
                >
                  {authBusy ? 'Connecting…' : 'Sign in with Google'}
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className={`border rounded-2xl p-4 space-y-3.5 ${cardCls}`}
              >
                <h2 className="font-serif text-2xl font-semibold">Submit Entry</h2>
                <input
                  required
                  placeholder="Full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputCls}
                />
                <input
                  required
                  type="tel"
                  placeholder="Mobile (+91...)"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className={inputCls}
                />
                <select
                  value={track}
                  onChange={(e) => setTrack(e.target.value)}
                  className={inputCls}
                >
                  {CHAMPIONSHIP_TRACKS.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.shortName}
                    </option>
                  ))}
                </select>
                <input
                  required
                  maxLength={24}
                  placeholder="12-digit UPI UTR (e.g. 436528194027)"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  className={`${inputCls} font-mono`}
                />
                <p
                  className={`text-[11px] leading-snug ${
                    utr.trim().length === 0
                      ? mutedCls
                      : validateUtr(utr).valid
                      ? 'text-[#1E5631]'
                      : 'text-[#8B261D]'
                  }`}
                >
                  {utr.trim().length === 0
                    ? 'Screenshot optional — valid 12-digit UPI UTR alone works. Fake/duplicate UTRs are blocked.'
                    : validateUtr(utr).valid
                    ? `Valid ${validateUtr(utr).rail} format.`
                    : validateUtr(utr).reason}
                </p>
                <label className="flex items-start gap-3 text-xs leading-relaxed py-1">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(e) => setAccepted(e.target.checked)}
                    className="w-5 h-5 mt-0.5 accent-[#0E1726] shrink-0"
                  />
                  <span>
                    I understand verification is manual and unpaid accounts expire permanently
                    after 24 hours.
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] text-sm font-semibold bg-[#0E1726] text-white rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting…' : 'Submit Registration'}
                </button>
                {regMsg && (
                  <p
                    className={`text-xs leading-relaxed ${
                      regMsg.ok ? 'text-[#1E5631]' : 'text-[#8B261D]'
                    }`}
                  >
                    {regMsg.text}
                  </p>
                )}
              </form>
            )}
          </div>
        )}

        {tab === 'vault' && (
          <div className="space-y-4">
            <div className={`border rounded-2xl p-4 space-y-2 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-2xl font-semibold">My Vault</h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#8A611C]">
                  <Lock className="w-3.5 h-3.5" />
                  Admin-Locked
                </span>
              </div>
              <p className={`text-xs leading-relaxed ${mutedCls}`}>
                Certificates, Letters of Recognition, and official badges remain locked until
                issued to your verified Google account by the administrator.
              </p>
              <p className="text-[11px] font-mono text-[#8A611C] tabular-nums">
                Live IST: {istStatus.formattedClock}
              </p>
            </div>

            {!currentUser ? (
              <div className={`border rounded-2xl p-5 space-y-3 text-center ${cardCls}`}>
                <Lock className="w-7 h-7 mx-auto text-[#8A611C]" />
                <p className="text-sm font-medium">Sign in with Google to view your vault.</p>
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  disabled={authBusy}
                  className="w-full min-h-[46px] text-sm font-semibold bg-[#0E1726] text-white rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {authBusy ? 'Signing in…' : 'Sign In with Google'}
                </button>
              </div>
            ) : (
              <>
                {myRegistrations.length > 0 && (
                  <div className={`border rounded-2xl p-4 space-y-3 ${cardCls}`}>
                    <h3 className="text-xs font-mono tracking-wider text-[#8A611C]">
                      MY REGISTRATIONS &amp; RECEIPTS ({myRegistrations.length})
                    </h3>
                    <div className="divide-y divide-current/10 text-xs">
                      {myRegistrations.map((reg) => (
                        <div key={reg.id} className="py-3 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold">{reg.edition}</p>
                            <span
                              className={`font-mono text-[10px] font-semibold shrink-0 ${
                                reg.paymentStatus === 'confirmed'
                                  ? 'text-[#1E5631]'
                                  : reg.paymentStatus === 'rejected'
                                  ? 'text-[#8B261D]'
                                  : 'text-[#8A611C]'
                              }`}
                            >
                              {reg.paymentStatus.replace('_', ' ').toUpperCase()}
                            </span>
                          </div>
                          <p className={`font-mono text-[11px] ${mutedCls}`}>
                            UTR: {reg.utr} · {reg.track}
                          </p>
                          {reg.receiptNumber && (
                            <p className="font-mono text-[11px] text-[#1E5631]">
                              Receipt: {reg.receiptNumber}
                            </p>
                          )}
                          {reg.paymentStatus === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => void downloadPaymentReceiptPdf(reg)}
                              className="mt-1 w-full min-h-[38px] text-[11px] font-semibold bg-[#0E1726] text-white rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Download Receipt PDF
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className={`border rounded-2xl p-4 space-y-3 ${cardCls}`}>
                  <h3 className="text-xs font-mono tracking-wider text-[#8A611C]">
                    ISSUED CERTIFICATES &amp; LOR ({issuedCredentials.length})
                  </h3>
                  {issuedCredentials.length === 0 ? (
                    <div className="py-4 text-center space-y-1.5">
                      <Lock className="w-6 h-6 mx-auto text-[#8A611C]/80" />
                      <p className="text-sm font-medium">No credentials issued yet.</p>
                      <p className={`text-xs ${mutedCls}`}>
                        Once the administrator issues your record, download buttons unlock here
                        automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {issuedCredentials.map((rec) => {
                        const unlocked = new CertificateArtifact(rec).isUnlockedFor(
                          session,
                          issuedCredentials
                        );
                        return (
                          <div
                            key={rec.id}
                            className={`border rounded-xl p-3.5 space-y-2.5 ${cardCls}`}
                          >
                            <div>
                              <p className="text-xs font-mono text-[#8A611C]">{rec.id}</p>
                              <p className="font-serif text-xl font-semibold leading-tight mt-0.5">
                                {rec.title}
                              </p>
                              <p className={`text-xs mt-0.5 ${mutedCls}`}>
                                {rec.edition} · {rec.score} ·{' '}
                                {rec.issuedAtDisplay ?? `${istStatus.formattedClock} IST`}
                              </p>
                            </div>
                            {unlocked ? (
                              <div className="grid grid-cols-3 gap-2">
                                <button
                                  type="button"
                                  disabled={vaultBusyId !== null}
                                  onClick={() => void handleMobileCredentialDownload(rec, 'png')}
                                  className="min-h-[42px] px-2 text-[11px] font-semibold bg-[#0E1726] text-white rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  PNG
                                </button>
                                <button
                                  type="button"
                                  disabled={vaultBusyId !== null}
                                  onClick={() => void handleMobileCredentialDownload(rec, 'pdf')}
                                  className="min-h-[42px] px-2 text-[11px] font-semibold bg-[#0E1726] text-white rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  PDF
                                </button>
                                <button
                                  type="button"
                                  disabled={vaultBusyId !== null}
                                  onClick={() => void handleMobileCredentialDownload(rec, 'lor')}
                                  className="min-h-[42px] px-2 text-[11px] font-semibold border border-[#C9A24B] text-[#8A611C] rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  LOR
                                </button>
                              </div>
                            ) : (
                              <p className="inline-flex items-center gap-1.5 text-xs text-[#8B261D]">
                                <Lock className="w-3.5 h-3.5" />
                                Locked pending valid admin issuance
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className={`border rounded-2xl p-4 space-y-3 ${cardCls}`}>
                  <h3 className="text-xs font-mono tracking-wider text-[#8A611C]">
                    OFFICIAL DIGITAL BADGES
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {OFFICIAL_BADGES.map((badge) => {
                      const matchingIssued = issuedCredentials.find(
                        (rec) =>
                          rec.status === 'valid' &&
                          (rec.badgeTier === badge.id ||
                            rec.title.toLowerCase().includes(badge.id))
                      );
                      const isUnlocked = new DigitalBadgeArtifact(
                        badge,
                        matchingIssued
                      ).isUnlockedFor(session, issuedCredentials);
                      return (
                        <div
                          key={badge.id}
                          className={`border rounded-xl p-3 flex flex-col items-center text-center gap-2 ${cardCls}`}
                        >
                          <div className={isUnlocked ? '' : 'opacity-55'}>
                            <OfficialBadgeMark badge={badge} size={96} />
                          </div>
                          <p className="font-serif text-sm font-semibold leading-tight">
                            {badge.title}
                          </p>
                          {isUnlocked ? (
                            <button
                              type="button"
                              disabled={vaultBusyId !== null}
                              onClick={() => void handleMobileBadgeDownload(badge, matchingIssued)}
                              className="w-full min-h-[38px] text-[11px] font-semibold bg-[#0E1726] text-white rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              <Download className="w-3 h-3" />
                              Save PNG
                            </button>
                          ) : (
                            <span className={`inline-flex items-center gap-1 text-[10px] font-mono ${mutedCls}`}>
                              <Lock className="w-3 h-3" />
                              Locked
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdminDashboard}
                    className="w-full min-h-[46px] text-xs font-semibold bg-[#E8CE82] text-[#0E1726] rounded-xl cursor-pointer"
                  >
                    Open Admin Command Center (Issue Credentials)
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'alerts' && (
          <NotificationsCenter
            notifications={notifications}
            isAdmin={isAdmin}
            onMarkRead={onMarkRead}
            onMarkAllRead={onMarkAllRead}
            onSendTest={onSendTestNotification}
            onRefresh={onRefreshStanding}
            testBusy={testBusy}
            dark={eyeNight}
          />
        )}

        {tab === 'verify' && (
          <div className="space-y-4">
            <form
              onSubmit={handleVerify}
              className={`border rounded-2xl p-4 space-y-3 ${cardCls}`}
            >
              <h2 className="font-serif text-2xl font-semibold">Verify Credential</h2>
              <p className={`text-xs ${mutedCls}`}>
                Enter the serial code from any certificate or QR link.
              </p>
              <input
                value={verifyId}
                onChange={(e) => setVerifyId(e.target.value)}
                placeholder="NX-2027-SPECIMEN"
                className={`${inputCls} font-mono`}
              />
              <button
                type="submit"
                disabled={verifyBusy}
                className="w-full min-h-[46px] text-sm font-semibold bg-[#0E1726] text-white rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                {verifyBusy ? 'Checking…' : 'Verify ID'}
              </button>
            </form>

            {verifyChecked && (
              <div className={`border rounded-2xl p-4 space-y-2 ${cardCls}`}>
                {verifyResult && verifyResult.status === 'valid' ? (
                  <>
                    <div className="flex items-center gap-2 text-[#1E5631] text-xs font-semibold">
                      <ShieldCheck className="w-4 h-4" />
                      Authentic Record
                    </div>
                    <p className="font-serif text-2xl font-semibold">{verifyResult.name}</p>
                    <p className={`text-xs ${mutedCls}`}>
                      {verifyResult.title} · {verifyResult.edition} ·{' '}
                      {verifyResult.prizeAmount}
                    </p>
                    <p className="text-xs font-mono">
                      Score: {verifyResult.score} · {verifyResult.id}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-[#8B261D]">
                    No verified record found for “{verifyId}”.
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onSwitchToDesktop}
              className={`w-full min-h-[46px] border rounded-xl text-xs font-semibold cursor-pointer ${cardCls}`}
            >
              Open Full Desktop Experience (Certificates &amp; Studio)
            </button>
          </div>
        )}
      </main>

      {/* Fixed Bottom Thumb-Zone Navigation (5 crisp tabs, safe-area inset) */}
      <nav
        aria-label="Mobile app navigation"
        className={`fixed bottom-0 left-0 right-0 z-40 border-t pb-safe backdrop-blur-md grid grid-cols-5 ${
          eyeNight
            ? 'bg-[#141B24]/95 border-[#2C394D]'
            : 'bg-[#FAF6EE]/95 border-[#E3DBCC]'
        }`}
      >
        {(
          [
            ['home', 'Home', Home],
            ['register', 'Register', CreditCard],
            ['vault', 'Vault', Award],
            ['alerts', 'Alerts', Bell],
            ['verify', 'Verify', Search],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`relative min-h-[56px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active
                  ? eyeNight
                    ? 'text-[#E8CE82]'
                    : 'text-[#0E1726]'
                  : mutedCls
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
              <span className="text-[10px] font-medium leading-none">{label}</span>
              {key === 'alerts' && unreadCount > 0 && (
                <span className="sr-only">({unreadCount} unread)</span>
              )}
              {key === 'alerts' && unreadCount > 0 && (
                <span className="absolute top-1.5 right-[22%] text-[10px] font-mono font-bold text-[#8A611C]">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
