import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Download,
  FileText,
  Printer,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  CHAMPIONSHIP_CONFIG,
  CHAMPIONSHIP_TRACKS,
  SPECIMEN_CREDENTIALS,
  type CredentialRecord,
} from '../data/championship';
import {
  downloadCertificatePdf,
  downloadCertificatePng,
  downloadLorPdf,
} from '../lib/exporters';
import {
  isAdminEmail,
  lookupRecognitionFromFirebase,
  publishRecognitionToFirebase,
} from '../lib/firebase';
import { CredentialPreview } from './CredentialPreview';

const LOCAL_STORAGE_KEY = 'nexathon_issued_credentials_v2';

type StudioTab = 'certificate' | 'lor' | 'verify';

interface CredentialsStudioProps {
  currentUser: User | null;
  initialVerifyId?: string;
}

function readLocalCredentials(): CredentialRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CredentialsStudio({
  currentUser,
  initialVerifyId = '',
}: CredentialsStudioProps) {
  const [tab, setTab] = useState<StudioTab>(initialVerifyId ? 'verify' : 'certificate');
  const [record, setRecord] = useState<CredentialRecord>(SPECIMEN_CREDENTIALS[0]);
  const [issuedList, setIssuedList] = useState<CredentialRecord[]>(() =>
    typeof window !== 'undefined' ? readLocalCredentials() : []
  );

  // Form fields
  const [winnerName, setWinnerName] = useState(SPECIMEN_CREDENTIALS[0].name);
  const [edition, setEdition] = useState<string>(CHAMPIONSHIP_CONFIG.edition);
  const [track, setTrack] = useState<string>(CHAMPIONSHIP_TRACKS[0].name);
  const [score, setScore] = useState('94 / 100');
  const [awardTitle, setAwardTitle] = useState('Monthly Champion');
  const [prizeAmount, setPrizeAmount] = useState<string>(
    CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted
  );
  const [awardDate, setAwardDate] = useState<string>(CHAMPIONSHIP_CONFIG.editionDateIso);
  const [studioNotice, setStudioNotice] = useState<string>('');
  const [exportBusy, setExportBusy] = useState<string | null>(null);

  // Verification state
  const [verifyInput, setVerifyInput] = useState(
    initialVerifyId || SPECIMEN_CREDENTIALS[0].id
  );
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<CredentialRecord | null>(
    initialVerifyId ? null : SPECIMEN_CREDENTIALS[0]
  );
  const [verifySearched, setVerifySearched] = useState<boolean>(!initialVerifyId);

  const isAdmin = isAdminEmail(currentUser?.email);

  const runVerificationLookup = async (idToCheck: string) => {
    const cleanId = idToCheck.trim();
    if (!cleanId) return;
    setVerifyBusy(true);
    setVerifySearched(false);

    try {
      const fbRecord = await lookupRecognitionFromFirebase(cleanId);
      if (fbRecord) {
        setVerifyResult(fbRecord);
        return;
      }

      const localMatch = readLocalCredentials().find(
        (item) => item.id.toLowerCase() === cleanId.toLowerCase()
      );
      if (localMatch) {
        setVerifyResult(localMatch);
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

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = winnerName.trim();
    if (!cleanedName) return;

    const serialSuffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    const year = new Date().getFullYear();
    const newRecord: CredentialRecord = {
      id: `NX-${year}-${serialSuffix}`,
      name: cleanedName,
      edition: edition.trim() || CHAMPIONSHIP_CONFIG.edition,
      track,
      score: score.trim() || 'Not published',
      date: awardDate || CHAMPIONSHIP_CONFIG.editionDateIso,
      prizeAmount: prizeAmount.trim() || CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted,
      title: awardTitle,
      issuedBy: 'Kapil · Founder & Authorised Signatory',
      status: 'valid',
      source: isAdmin ? 'firebase' : 'local',
    };

    const syncedToCloud = isAdmin ? await publishRecognitionToFirebase(newRecord) : false;

    const nextList = [newRecord, ...issuedList.filter((item) => item.id !== newRecord.id)].slice(
      0,
      20
    );
    setIssuedList(nextList);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage quota issues
    }

    setRecord(newRecord);
    setVerifyInput(newRecord.id);
    setVerifyResult(newRecord);
    setVerifySearched(true);

    if (syncedToCloud) {
      setStudioNotice(
        `Issued ${newRecord.id} and published to the live public verification ledger.`
      );
    } else if (isAdmin) {
      setStudioNotice(
        `Issued ${newRecord.id} locally. Ensure Firebase database rules permit admin writes to publish globally.`
      );
    } else {
      setStudioNotice(
        `Generated preview credential ${newRecord.id} locally. Sign in with the administrator account to publish permanently.`
      );
    }
  };

  const handleDownloadCertPng = async () => {
    setExportBusy('cert-png');
    try {
      await downloadCertificatePng(record);
    } finally {
      setExportBusy(null);
    }
  };

  const handleDownloadCertPdf = async () => {
    setExportBusy('cert-pdf');
    try {
      await downloadCertificatePdf(record);
    } finally {
      setExportBusy(null);
    }
  };

  const handleDownloadLorPdf = async () => {
    setExportBusy('lor-pdf');
    try {
      await downloadLorPdf(record);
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
              Recognition &amp; Verification Studio
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[#0E1726] leading-tight">
              Issue once. Verify forever.
            </h2>
            <p className="text-[15px] text-[#5E5850]">
              Compose archival Certificates of Championship and signed Letters of Recognition
              aligned to the {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} monthly grant, each
              bearing a unique QR verification code.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Credential studio views"
            className="no-print inline-flex items-center p-1 bg-[#EAE4D9] rounded-sm shrink-0 self-start lg:self-auto"
          >
            {(
              [
                ['certificate', 'Certificate'],
                ['lor', 'Letter of Recognition'],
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
                  confirm authenticity.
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
                <p className="text-xs font-medium text-[#5E5850]">Quick Lookup</p>
                <div className="flex flex-wrap gap-2">
                  {[SPECIMEN_CREDENTIALS[0], ...issuedList.slice(0, 3)].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setVerifyInput(item.id);
                        void runVerificationLookup(item.id);
                      }}
                      className="text-xs font-mono text-[#1E3A5F] hover:text-[#0E1726] underline underline-offset-4 cursor-pointer"
                    >
                      {item.id}
                    </button>
                  ))}
                </div>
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
                        Verified Authentic Record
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
                      <dt className="text-xs text-[#5E5850]">Competition Date</dt>
                      <dd className="font-mono text-[#0E1726] tabular-nums mt-0.5">
                        {verifyResult.date}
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
                          : verifyResult.source === 'specimen'
                          ? 'Official Specimen Charter'
                          : 'Local Browser Preview'}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setRecord(verifyResult);
                        setTab('certificate');
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer"
                    >
                      Open Certificate View
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecord(verifyResult);
                        setTab('lor');
                      }}
                      className="px-4 py-2 text-xs font-semibold border border-[#0E1726]/25 text-[#0E1726] hover:bg-[#F1EDE5] transition-colors rounded-sm cursor-pointer"
                    >
                      Open Letter of Recognition
                    </button>
                  </div>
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
                      Verify the exact ID printed beneath the QR code.
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#5E5850]">
                  Enter a credential ID to inspect its verified standing.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
            {/* Composer Panel */}
            <form
              onSubmit={handleIssue}
              className="no-print xl:col-span-4 bg-[#FFFFFF] border border-[#E5DFD5] p-6 space-y-4"
            >
              <div className="border-b border-[#E5DFD5] pb-3">
                <p className="text-xs font-semibold text-[#0E1726]">
                  {isAdmin ? 'Administrator Issuance Console' : 'Interactive Credential Composer'}
                </p>
                <p className="text-xs text-[#5E5850] mt-1">
                  {isAdmin
                    ? 'Signed in as authorised signatory. New records publish live.'
                    : 'Customize fields to preview and export crisp PDF/PNG charters.'}
                </p>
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
                  className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                >
                  <option value="Monthly Champion">Monthly Champion</option>
                  <option value="National Finalist">National Finalist</option>
                  <option value="Track Distinction Laureate">Track Distinction Laureate</option>
                  <option value="Verified Contender">Verified Contender</option>
                </select>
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

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {isAdmin ? 'Issue & Publish Credential' : 'Generate Preview Credential'}
              </button>

              {studioNotice && (
                <p className="text-xs leading-relaxed text-[#1E3A5F] bg-[#F1EDE5] p-3 border border-[#D8CEBE]">
                  {studioNotice}
                </p>
              )}

              {/* Export action bar */}
              <div className="pt-3 border-t border-[#E5DFD5] space-y-2">
                <p className="text-[11px] font-semibold text-[#5E5850]">
                  High-Resolution Exports
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
                  {tab === 'certificate' ? (
                    <>
                      <button
                        type="button"
                        onClick={handleDownloadCertPdf}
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
                        onClick={handleDownloadCertPng}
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
                      onClick={handleDownloadLorPdf}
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
            </form>

            {/* Live Archival Preview */}
            <div className="xl:col-span-8">
              <CredentialPreview record={record} mode={tab} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
