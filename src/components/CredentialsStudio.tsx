import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Printer,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  CHAMPIONSHIP_CONFIG,
  CHAMPIONSHIP_TRACKS,
  SPECIMEN_CREDENTIALS,
  type BadgeTier,
  type CredentialRecord,
  type ISTStatus,
} from '../data/championship';
import {
  CertificateArtifact,
  LetterOfRecognitionArtifact,
  RoyalTimeService,
  type BaseAccountSession,
} from '../domain/NexathonOOP';
import {
  downloadCertificatePdf,
  downloadCertificatePng,
  downloadLorPdf,
} from '../lib/exporters';
import {
  lookupRecognitionFromFirebase,
  publishRecognitionToFirebase,
  sanitizeSerialId,
} from '../lib/firebase';
import {
  fetchLearnerStandingsAdmin,
  sendAdHocNotification,
  type LearnerStanding,
} from '../lib/lifecycle';
import { CredentialPreview } from './CredentialPreview';

type StudioTab = 'certificate' | 'lor' | 'verify';

interface CredentialsStudioProps {
  session: BaseAccountSession;
  issuedCredentials: CredentialRecord[];
  istStatus: ISTStatus;
  initialVerifyId?: string;
  onCredentialIssued: (record: CredentialRecord) => void;
}

export function CredentialsStudio({
  session,
  issuedCredentials,
  istStatus,
  initialVerifyId = '',
  onCredentialIssued,
}: CredentialsStudioProps) {
  const canIssue = session.canIssueCredentials();
  const [tab, setTab] = useState<StudioTab>(initialVerifyId ? 'verify' : 'certificate');
  const [selectedRecord, setSelectedRecord] = useState<CredentialRecord | null>(null);

  // Admin-only Google learner picker so Admin issues strictly to verified accounts
  const [learners, setLearners] = useState<LearnerStanding[]>([]);
  const [selectedLearnerUid, setSelectedLearnerUid] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [winnerName, setWinnerName] = useState('');
  const [edition, setEdition] = useState<string>(CHAMPIONSHIP_CONFIG.edition);
  const [track, setTrack] = useState<string>(CHAMPIONSHIP_TRACKS[0].name);
  const [score, setScore] = useState('94 / 100');
  const [awardTitle, setAwardTitle] = useState('Monthly Champion');
  const [badgeTier, setBadgeTier] = useState<BadgeTier>('champion');
  const [prizeAmount, setPrizeAmount] = useState<string>(
    CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted
  );
  const [awardDate, setAwardDate] = useState<string>(() => RoyalTimeService.todayIso());
  const [studioNotice, setStudioNotice] = useState<string>('');
  const [issueBusy, setIssueBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState<string | null>(null);

  // Public verification state (strictly read-only for non-admin users)
  const [verifyInput, setVerifyInput] = useState(
    initialVerifyId || SPECIMEN_CREDENTIALS[0].id
  );
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<CredentialRecord | null>(
    initialVerifyId ? null : SPECIMEN_CREDENTIALS[0]
  );
  const [verifySearched, setVerifySearched] = useState<boolean>(!initialVerifyId);

  // Load learner directory ONLY for verified Administrator
  useEffect(() => {
    if (!canIssue) {
      setLearners([]);
      return;
    }
    void fetchLearnerStandingsAdmin().then((list) => {
      setLearners(list.filter((l) => !l.isExemptAdmin));
    });
  }, [canIssue]);

  // Keep participant's active credential synced with admin-issued records only
  useEffect(() => {
    if (canIssue) {
      if (!selectedRecord) setSelectedRecord(SPECIMEN_CREDENTIALS[0]);
      return;
    }
    if (issuedCredentials.length > 0) {
      setSelectedRecord((prev) =>
        prev && issuedCredentials.some((c) => c.id === prev.id)
          ? prev
          : issuedCredentials[0]
      );
    } else {
      setSelectedRecord(null);
    }
  }, [canIssue, issuedCredentials, selectedRecord]);

  const handleSelectLearner = (uid: string) => {
    setSelectedLearnerUid(uid);
    const match = learners.find((l) => l.uid === uid);
    if (match) {
      setWinnerName(match.displayName);
      setRecipientEmail(match.email);
    }
  };

  const runVerificationLookup = async (idToCheck: string) => {
    const cleanId = sanitizeSerialId(idToCheck);
    if (!cleanId) return;
    setVerifyInput(cleanId);
    setVerifyBusy(true);
    setVerifySearched(false);

    try {
      const fbRecord = await lookupRecognitionFromFirebase(cleanId);
      if (fbRecord) {
        setVerifyResult(fbRecord);
        return;
      }

      const specimenMatch = SPECIMEN_CREDENTIALS.find(
        (item) => item.id.toLowerCase() === cleanId.toLowerCase()
      );
      setVerifyResult(specimenMatch ?? null);
    } finally {
      setVerifyBusy(false);
      setVerifySearched(true);
    }
  };

  useEffect(() => {
    if (initialVerifyId) {
      setTab('verify');
      setVerifyInput(initialVerifyId);
      void runVerificationLookup(initialVerifyId);
    }
  }, [initialVerifyId]);

  const handleAdminIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canIssue) return;
    const cleanedName = winnerName.trim();
    const cleanedEmail = recipientEmail.trim().toLowerCase();
    if (!cleanedName) return;

    setIssueBusy(true);
    setStudioNotice('');
    try {
      const nowMs = Date.now();
      const issuedAtDisplay = `${RoyalTimeService.formatFullDateTime(nowMs)} IST`;
      const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      const bytes = new Uint8Array(8);
      if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i++) {
          bytes[i] = Math.floor(Math.random() * 256);
        }
      }
      const serialSuffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
      const year = new Date(nowMs).getFullYear();

      const newRecord: CredentialRecord = {
        id: `NX-${year}-${serialSuffix}`,
        name: cleanedName,
        edition: edition.trim() || CHAMPIONSHIP_CONFIG.edition,
        track,
        score: score.trim() || 'Not published',
        date: awardDate || RoyalTimeService.todayIso(),
        prizeAmount: prizeAmount.trim() || CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted,
        title: awardTitle,
        badgeTier,
        recipientEmail: cleanedEmail || undefined,
        recipientUid: selectedLearnerUid || undefined,
        issuedBy: 'Kapil · Founder & Authorised Signatory',
        issuedAtMs: nowMs,
        issuedAtDisplay,
        status: 'valid',
        source: 'firebase',
      };

      const synced = await publishRecognitionToFirebase(newRecord);
      if (synced) {
        onCredentialIssued(newRecord);
        setSelectedRecord(newRecord);
        setVerifyInput(newRecord.id);
        setVerifyResult(newRecord);
        setVerifySearched(true);

        if (selectedLearnerUid || cleanedEmail) {
          await sendAdHocNotification({
            recipientUid: selectedLearnerUid || 'ADMIN',
            recipientEmail: cleanedEmail || CHAMPIONSHIP_CONFIG.adminEmail,
            kind: 'payment',
            title: `Credential Unlocked: ${awardTitle} (${newRecord.id})`,
            body: `Administrator issued your ${awardTitle} Certificate, Letter of Recognition, and Digital Badge on ${issuedAtDisplay}. Log in to download.`,
            smsPreview: true,
          });
        }

        setStudioNotice(
          `Issued ${newRecord.id} for ${cleanedName}${cleanedEmail ? ` (${cleanedEmail})` : ''} at ${issuedAtDisplay}. Certificate, LOR & Badge are now unlocked for this recipient.`
        );
      } else {
        setStudioNotice(
          'Cloud publication failed. Confirm firestore.rules are deployed and you are signed in as kapilnarula27july@gmail.com.'
        );
      }
    } finally {
      setIssueBusy(false);
    }
  };

  const activeArtifact =
    selectedRecord && tab === 'lor'
      ? new LetterOfRecognitionArtifact(selectedRecord)
      : selectedRecord
      ? new CertificateArtifact(selectedRecord)
      : null;

  const canExportActive = Boolean(
    activeArtifact && activeArtifact.isUnlockedFor(session, issuedCredentials)
  );

  const handleDownloadCertPng = async () => {
    if (!selectedRecord || !canExportActive) return;
    setExportBusy('cert-png');
    try {
      await downloadCertificatePng(selectedRecord);
    } finally {
      setExportBusy(null);
    }
  };

  const handleDownloadCertPdf = async () => {
    if (!selectedRecord || !canExportActive) return;
    setExportBusy('cert-pdf');
    try {
      await downloadCertificatePdf(selectedRecord);
    } finally {
      setExportBusy(null);
    }
  };

  const handleDownloadLorPdf = async () => {
    if (!selectedRecord || !canExportActive) return;
    setExportBusy('lor-pdf');
    try {
      await downloadLorPdf(selectedRecord);
    } finally {
      setExportBusy(null);
    }
  };

  return (
    <section
      id="credentials"
      className="scroll-mt-16 bg-[#FAF8F4] border-b border-[#E5DFD5] py-20 lg:py-24"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        {/* Section header + segmented mode tabs */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#E5DFD5] pb-8">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
              {canIssue
                ? 'Administrator Issuance & Verification Studio'
                : 'My Issued Credentials & Public Verification'}
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[#0E1726] leading-tight">
              {canIssue ? 'Issue once. Verify forever.' : 'Official Recognition Vault.'}
            </h2>
            <p className="text-[15px] text-[#5E5850]">
              {canIssue
                ? 'Strictly restricted to the authorised administrator. Issue timestamped Certificates, LORs, and Badges directly to verified Google accounts.'
                : 'All Certificates of Championship, Letters of Recognition, and Digital Badges remain locked until issued by the Administrator.'}
            </p>
            <p className="text-xs font-mono text-[#1E3A5F] tabular-nums">
              Live Registry Clock: {istStatus.formattedClock} IST
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Credential views"
            className="no-print inline-flex items-center p-1 bg-[#EAE4D9] rounded-sm shrink-0 self-start lg:self-auto"
          >
            {(
              [
                ['certificate', canIssue ? 'Certificate' : 'My Certificate'],
                ['lor', canIssue ? 'Letter of Recognition' : 'My LOR'],
                ['verify', 'Verify ID'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`px-4 py-2 text-xs font-semibold transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === key
                    ? 'bg-[#FFFFFF] text-[#0E1726] shadow-xs'
                    : 'text-[#5E5850] hover:text-[#0E1726]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'verify' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 bg-[#FFFFFF] border border-[#E5DFD5] p-6 sm:p-8 space-y-6">
              <div className="space-y-2">
                <h3 className="font-serif text-2xl font-semibold text-[#0E1726]">
                  Public Credential Ledger
                </h3>
                <p className="text-sm text-[#5E5850] leading-relaxed">
                  Enter any NEXATHON serial identifier from a certificate footer or QR scan to
                  verify authenticity.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runVerificationLookup(verifyInput);
                }}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="verify-serial-input"
                    className="block text-xs font-semibold text-[#141311] mb-1.5"
                  >
                    Certificate or LOR Serial ID
                  </label>
                  <input
                    id="verify-serial-input"
                    type="text"
                    value={verifyInput}
                    onChange={(e) => setVerifyInput(e.target.value)}
                    placeholder="e.g. NX-2027-SPECIMEN"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm focus:border-[#1E3A5F]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifyBusy}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                >
                  <Search className="w-4 h-4" />
                  {verifyBusy ? 'Checking Register…' : 'Verify Credential'}
                </button>
              </form>

              <div className="border-t border-[#E5DFD5] pt-4 space-y-2">
                <p className="text-xs font-medium text-[#5E5850]">Reference Lookup</p>
                <button
                  type="button"
                  onClick={() => {
                    setVerifyInput(SPECIMEN_CREDENTIALS[0].id);
                    void runVerificationLookup(SPECIMEN_CREDENTIALS[0].id);
                  }}
                  className="text-xs font-mono text-[#1E3A5F] hover:text-[#0E1726] underline underline-offset-4 cursor-pointer"
                >
                  {SPECIMEN_CREDENTIALS[0].id}
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E5DFD5] p-6 sm:p-10 min-h-[300px] flex flex-col justify-center">
              {verifyBusy ? (
                <p className="text-sm text-[#5E5850]">Consulting the verification ledger…</p>
              ) : verifyResult && verifyResult.status === 'valid' ? (
                <div className="space-y-6">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-6 h-6 text-[#1E5631] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-semibold tracking-[0.12em] text-[#1E5631]">
                        {verifyResult.source === 'specimen'
                          ? 'Official Specimen Reference (Read-Only)'
                          : 'Verified Authentic Cloud Record'}
                      </p>
                      <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0E1726] mt-1">
                        {verifyResult.name}
                      </h3>
                      <p className="text-sm text-[#5E5850] mt-1">
                        {verifyResult.title} · {verifyResult.edition} · Award{' '}
                        <span className="font-mono font-medium text-[#8A611C]">
                          {verifyResult.prizeAmount}
                        </span>
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-y border-[#E5DFD5] py-5 text-sm">
                    <div>
                      <dt className="text-xs text-[#5E5850]">Registry Serial ID</dt>
                      <dd className="font-mono text-[#0E1726] mt-0.5">{verifyResult.id}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#5E5850]">Discipline Track</dt>
                      <dd className="text-[#0E1726] mt-0.5">{verifyResult.track}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#5E5850]">Final Score</dt>
                      <dd className="font-mono text-[#0E1726] tabular-nums mt-0.5">
                        {verifyResult.score}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#5E5850]">Issued Timestamp (IST)</dt>
                      <dd className="font-mono text-[#0E1726] tabular-nums mt-0.5 text-xs">
                        {verifyResult.issuedAtDisplay || verifyResult.date}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#5E5850]">Authorised Signatory</dt>
                      <dd className="text-[#0E1726] mt-0.5">{verifyResult.issuedBy}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#5E5850]">Record Origin</dt>
                      <dd className="text-[#0E1726] mt-0.5">
                        {verifyResult.source === 'firebase'
                          ? 'Published Cloud Register'
                          : 'Official Specimen Reference'}
                      </dd>
                    </div>
                  </dl>

                  {session.canDownloadCredential(verifyResult, issuedCredentials) ? (
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const owned =
                            issuedCredentials.find((c) => c.id === verifyResult.id) ?? verifyResult;
                          setSelectedRecord(owned);
                          setTab('certificate');
                        }}
                        className="px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer"
                      >
                        Open Certificate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const owned =
                            issuedCredentials.find((c) => c.id === verifyResult.id) ?? verifyResult;
                          setSelectedRecord(owned);
                          setTab('lor');
                        }}
                        className="px-4 py-2 text-xs font-semibold border border-[#0E1726]/25 text-[#0E1726] hover:bg-[#F1EDE5] transition-colors rounded-sm cursor-pointer"
                      >
                        Open Letter of Recognition
                      </button>
                    </div>
                  ) : (
                    <p className="inline-flex items-center gap-2 text-xs text-[#5E5850]">
                      <Lock className="w-3.5 h-3.5 text-[#8A611C]" />
                      Download is restricted exclusively to the verified recipient or
                      administrator.
                    </p>
                  )}
                </div>
              ) : verifySearched ? (
                <div className="flex items-start gap-3">
                  <XCircle className="w-6 h-6 text-[#8B261D] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold tracking-[0.12em] text-[#8B261D]">
                      Record Not Found or Revoked
                    </p>
                    <p className="text-sm text-[#5E5850] leading-relaxed">
                      No verified certificate or letter matches serial identifier{' '}
                      <span className="font-mono text-[#0E1726]">{verifyInput || '—'}</span>.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : !canIssue ? (
          /* ---------------- NON-ADMIN / PARTICIPANT STRICT LOCKED VAULT ---------------- */
          selectedRecord && canExportActive ? (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
              <div className="no-print xl:col-span-4 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-5">
                <div className="border-b border-[#E5DFD5] pb-3 space-y-1">
                  <p className="text-xs font-semibold text-[#1E5631] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    Unlocked by Administrator
                  </p>
                  <p className="text-xs text-[#5E5850]">
                    Issued to <span className="font-mono">{session.email}</span>
                  </p>
                </div>

                {issuedCredentials.length > 1 && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Select Issued Credential
                    </label>
                    <select
                      value={selectedRecord.id}
                      onChange={(e) => {
                        const match = issuedCredentials.find((c) => c.id === e.target.value);
                        if (match) setSelectedRecord(match);
                      }}
                      className="w-full px-3 py-2 text-xs font-mono bg-[#FAF8F4] border border-[#D8CEBE] rounded-sm"
                    >
                      {issuedCredentials.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} · {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-2">
                  {tab === 'certificate' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleDownloadCertPdf()}
                        disabled={exportBusy === 'cert-pdf'}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer disabled:opacity-60"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {exportBusy === 'cert-pdf'
                          ? 'Rendering PDF…'
                          : 'Download Certificate PDF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadCertPng()}
                        disabled={exportBusy === 'cert-png'}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold border border-[#D8CEBE] text-[#0E1726] rounded-sm cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {exportBusy === 'cert-png'
                          ? 'Rendering PNG…'
                          : 'Download Certificate PNG'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleDownloadLorPdf()}
                      disabled={exportBusy === 'lor-pdf'}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer disabled:opacity-60"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {exportBusy === 'lor-pdf' ? 'Rendering LOR PDF…' : 'Download LOR PDF'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium text-[#5E5850] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Archival Copy
                  </button>
                </div>
              </div>

              <div className="xl:col-span-8">
                <CredentialPreview record={selectedRecord} mode={tab} />
              </div>
            </div>
          ) : (
            <div className="bg-[#FFFFFF] border border-[#D8CEBE] p-8 sm:p-14 text-center max-w-3xl mx-auto space-y-5">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#FAF8F4] border border-[#C9A24B]/50 flex items-center justify-center">
                <Lock className="w-6 h-6 text-[#8A611C]" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-mono tracking-[0.16em] text-[#8A611C]">
                  LOCKED · ADMIN ISSUANCE REQUIRED
                </p>
                <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0E1726]">
                  {tab === 'lor'
                    ? 'Letter of Recognition is Locked'
                    : 'Certificate of Championship is Locked'}
                </h3>
                <p className="text-sm text-[#5E5850] max-w-xl mx-auto leading-relaxed">
                  {session.isAuthenticated
                    ? `Signed in as ${session.email}. No official credentials have been issued to this account yet. Certificates, Letters of Recognition, and Badges automatically unlock once released by the administrator.`
                    : 'Sign in with Google after completing your verified participation. Certificate issuance is strictly restricted to the administrator.'}
                </p>
              </div>
              <p className="text-xs font-mono text-[#5E5850] tabular-nums">
                Current Verified Time (IST): {istStatus.formattedClock} IST
              </p>
            </div>
          )
        ) : (
          /* ---------------- STRICTLY ADMIN-ONLY ISSUANCE CONSOLE ---------------- */
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleAdminIssue}
              className="no-print xl:col-span-4 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4"
            >
              <div className="border-b border-[#E5DFD5] pb-3">
                <p className="text-xs font-semibold text-[#0E1726]">
                  Administrator Issuance Console
                </p>
                <p className="text-xs text-[#5E5850] mt-1">
                  Authorised signatory: <span className="font-mono">{session.email}</span>
                </p>
              </div>

              <div>
                <label
                  htmlFor="issue-learner-select"
                  className="block text-xs font-medium text-[#141311] mb-1"
                >
                  Select Google Sign-Up (paid or unpaid)
                </label>
                <select
                  id="issue-learner-select"
                  value={selectedLearnerUid}
                  onChange={(e) => handleSelectLearner(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                >
                  <option value="">Manual entry below…</option>
                  {learners.map((l) => (
                    <option key={l.uid} value={l.uid}>
                      {l.displayName} ({l.email}) · {l.statusLabel.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="recipient-email"
                  className="block text-xs font-medium text-[#141311] mb-1"
                >
                  Recipient Google email (unlocks vault)
                </label>
                <input
                  id="recipient-email"
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="learner@gmail.com"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="winner-name"
                  className="block text-xs font-medium text-[#141311] mb-1"
                >
                  Recipient full name
                </label>
                <input
                  id="winner-name"
                  type="text"
                  required
                  value={winnerName}
                  onChange={(e) => setWinnerName(e.target.value)}
                  placeholder="Full legal / award name"
                  className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="award-edition"
                    className="block text-xs font-medium text-[#141311] mb-1"
                  >
                    Edition
                  </label>
                  <input
                    id="award-edition"
                    type="text"
                    required
                    value={edition}
                    onChange={(e) => setEdition(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="award-grant"
                    className="block text-xs font-medium text-[#141311] mb-1"
                  >
                    Monthly grant
                  </label>
                  <input
                    id="award-grant"
                    type="text"
                    value={prizeAmount}
                    onChange={(e) => setPrizeAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="award-title"
                    className="block text-xs font-medium text-[#141311] mb-1"
                  >
                    Distinction title
                  </label>
                  <select
                    id="award-title"
                    value={awardTitle}
                    onChange={(e) => setAwardTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                  >
                    <option value="Monthly Champion">Monthly Champion</option>
                    <option value="Global Finalist">Global Finalist</option>
                    <option value="Track Distinction Laureate">Track Distinction</option>
                    <option value="Verified Contender">Verified Contender</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="badge-tier"
                    className="block text-xs font-medium text-[#141311] mb-1"
                  >
                    Unlock Badge Tier
                  </label>
                  <select
                    id="badge-tier"
                    value={badgeTier}
                    onChange={(e) => setBadgeTier(e.target.value as BadgeTier)}
                    className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                  >
                    <option value="champion">Monthly Champion</option>
                    <option value="finalist">Global Finalist</option>
                    <option value="distinction">Track Distinction</option>
                    <option value="contender">Verified Contender</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="award-track"
                  className="block text-xs font-medium text-[#141311] mb-1"
                >
                  Specialist track
                </label>
                <select
                  id="award-track"
                  value={track}
                  onChange={(e) => setTrack(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                >
                  {CHAMPIONSHIP_TRACKS.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="award-score"
                    className="block text-xs font-medium text-[#141311] mb-1"
                  >
                    Final score
                  </label>
                  <input
                    id="award-score"
                    type="text"
                    value={score}
                    onChange={(e) => setScore(e.target.value)}
                    placeholder="94 / 100"
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="award-date"
                    className="block text-xs font-medium text-[#141311] mb-1"
                  >
                    Competition date
                  </label>
                  <input
                    id="award-date"
                    type="date"
                    required
                    value={awardDate}
                    onChange={(e) => setAwardDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                  />
                </div>
              </div>

              <p className="text-[11px] font-mono text-[#5E5850]">
                Issuance Timestamp: {istStatus.formattedClock} IST
              </p>

              <button
                type="submit"
                disabled={issueBusy}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4" />
                {issueBusy ? 'Publishing…' : 'Issue & Unlock Credential'}
              </button>

              {studioNotice && (
                <p className="text-xs leading-relaxed text-[#1E3A5F] bg-[#F1EDE5] p-3 border border-[#D8CEBE]">
                  {studioNotice}
                </p>
              )}

              {/* Admin Export Controls */}
              {selectedRecord && (
                <div className="pt-3 border-t border-[#E5DFD5] space-y-2">
                  <p className="text-[11px] font-semibold text-[#5E5850]">
                    Administrator Exports ({selectedRecord.id})
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {tab === 'certificate' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDownloadCertPdf()}
                          disabled={exportBusy === 'cert-pdf'}
                          className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold border border-[#0E1726] text-[#0E1726] hover:bg-[#0E1726] hover:text-[#FAF8F4] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {exportBusy === 'cert-pdf'
                            ? 'Rendering PDF…'
                            : 'Download Certificate PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadCertPng()}
                          disabled={exportBusy === 'cert-png'}
                          className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold border border-[#D8CEBE] text-[#141311] hover:bg-[#F1EDE5] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {exportBusy === 'cert-png'
                            ? 'Rendering PNG…'
                            : 'Download Certificate PNG'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDownloadLorPdf()}
                        disabled={exportBusy === 'lor-pdf'}
                        className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold border border-[#0E1726] text-[#0E1726] hover:bg-[#0E1726] hover:text-[#FAF8F4] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {exportBusy === 'lor-pdf' ? 'Rendering LOR PDF…' : 'Download LOR PDF'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium text-[#5E5850] hover:text-[#0E1726] hover:bg-[#F1EDE5] transition-colors rounded-sm cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Archival Sheet
                    </button>
                  </div>
                </div>
              )}
            </form>

            {/* Live Archival Preview */}
            <div className="xl:col-span-8">
              <CredentialPreview
                record={selectedRecord ?? SPECIMEN_CREDENTIALS[0]}
                mode={tab}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
