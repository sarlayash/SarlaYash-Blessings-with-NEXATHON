import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Copy, Download, Lock, LogOut } from 'lucide-react';
import {
  CHAMPIONSHIP_CONFIG,
  CHAMPIONSHIP_TRACKS,
  GLOBAL_COUNTRIES,
  type EditionRecord,
  type ISTStatus,
} from '../data/championship';
import {
  fetchAnnouncements,
  fetchUserRegistrations,
  firebaseProjectId,
  isVerifiedAdmin,
  loadProfileFromFirebase,
  saveProfileToFirebase,
  submitRegistrationToFirebase,
  type AnnouncementRecord,
  type ProfileData,
  type RegistrationRecord,
} from '../lib/firebase';
import {
  formatCountdown,
  notifyAdminPaymentSubmitted,
  type InAppNotification,
  type LearnerStanding,
} from '../lib/lifecycle';
import { downloadPaymentReceiptPdf } from '../lib/exporters';
import { validateOptionalScreenshot, validateUtr } from '../lib/utr';
import { NotificationsCenter } from './NotificationsCenter';

interface RegistrationPortalProps {
  currentUser: User | null;
  standing: LearnerStanding | null;
  notifications: InAppNotification[];
  testBusy: boolean;
  istStatus: ISTStatus;
  editions: EditionRecord[];
  authNotice: string;
  authBusy: boolean;
  onGoogleSignIn: () => Promise<void>;
  onOpenAdminDashboard: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSendTestNotification: () => void;
  onRefreshStanding: () => void;
  onLogOff: () => void;
}

type PortalTab = 'register' | 'submissions' | 'notifications' | 'profile';

function sameCalendarMonth(ts?: number): boolean {
  if (!ts) return false;
  const old = new Date(ts);
  const now = new Date();
  return old.getFullYear() === now.getFullYear() && old.getMonth() === now.getMonth();
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.6-5.5 3.6-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 2.7 14.7 1.8 12 1.8 6.4 1.8 1.8 6.4 1.8 12S6.4 22.2 12 22.2c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
      />
    </svg>
  );
}

export function RegistrationPortal({
  currentUser,
  standing,
  notifications,
  testBusy,
  istStatus,
  editions,
  authNotice,
  authBusy,
  onGoogleSignIn,
  onOpenAdminDashboard,
  onMarkRead,
  onMarkAllRead,
  onSendTestNotification,
  onRefreshStanding,
  onLogOff,
}: RegistrationPortalProps) {
  const [activeTab, setActiveTab] = useState<PortalTab>('register');
  const [localNotice, setLocalNotice] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);

  const openEditions = editions.filter((ed) => ed.status === 'open');
  const availableEditions = openEditions.length > 0 ? openEditions : editions;

  // Registration form state
  const [selectedEditionId, setSelectedEditionId] = useState<string>(
    availableEditions[0]?.id ?? 'nexathon-2027-01'
  );
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [country, setCountry] = useState('India');
  const [institution, setInstitution] = useState('');
  const [track, setTrack] = useState(CHAMPIONSHIP_TRACKS[0].name);
  const [educationLevel, setEducationLevel] = useState('College / University');
  const [utr, setUtr] = useState('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptSizeBytes, setReceiptSizeBytes] = useState<number | undefined>(undefined);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [regMessage, setRegMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [regBusy, setRegBusy] = useState(false);

  // Participant data
  const [myRegistrations, setMyRegistrations] = useState<RegistrationRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);

  // Profile state
  const [profile, setProfile] = useState<ProfileData>({
    name: '',
    awardName: '',
    mobile: '',
    country: 'India',
    institution: '',
    linkedin: '',
    github: '',
    upi: '',
  });
  const [profileNotice, setProfileNotice] = useState<string>('');
  const [profileBusy, setProfileBusy] = useState(false);

  const isAdmin = isVerifiedAdmin(currentUser);
  const displayNotice = localNotice || authNotice;
  const activeEdition =
    availableEditions.find((ed) => ed.id === selectedEditionId) ?? availableEditions[0];

  useEffect(() => {
    void fetchAnnouncements().then(setAnnouncements);
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setMyRegistrations([]);
      return;
    }
    setFullName((prev) => prev || currentUser.displayName || '');
    void loadProfileFromFirebase(currentUser.uid).then((loaded) => {
      if (loaded) {
        setProfile(loaded);
      } else {
        setProfile((prev) => ({
          ...prev,
          name: prev.name || currentUser.displayName || '',
          awardName: prev.awardName || currentUser.displayName || '',
        }));
      }
    });
    void fetchUserRegistrations(currentUser.uid).then(setMyRegistrations);
  }, [currentUser]);

  const handleSignOut = () => {
    setLocalNotice('');
    onLogOff();
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(CHAMPIONSHIP_CONFIG.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      setCopiedUpi(false);
    }
  };

  const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setReceiptFileName('');
      setReceiptSizeBytes(undefined);
      return;
    }
    const check = validateOptionalScreenshot({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!check.valid) {
      setRegMessage({
        type: 'error',
        text: check.error ?? 'Optional screenshot must be PNG, JPG, or WEBP (max 2 MB).',
      });
      e.target.value = '';
      setReceiptFileName('');
      setReceiptSizeBytes(undefined);
      return;
    }
    setRegMessage(null);
    setReceiptFileName(file.name);
    setReceiptSizeBytes(file.size);
  };

  const handleRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegMessage(null);

    if (!currentUser) {
      setRegMessage({
        type: 'error',
        text: 'Google Sign-In is required before submitting your registration.',
      });
      return;
    }

    if (!acceptedRules) {
      setRegMessage({
        type: 'error',
        text: 'Please confirm that you accept the competition rules and privacy policy.',
      });
      return;
    }

    const digitsOnly = mobile.replace(/\D/g, '');
    if (digitsOnly.length < 8) {
      setRegMessage({
        type: 'error',
        text: 'Enter a valid mobile number including country code.',
      });
      return;
    }

    const utrCheck = validateUtr(utr);
    if (!utrCheck.valid) {
      setRegMessage({
        type: 'error',
        text: utrCheck.reason ?? 'Enter a valid 12-digit UPI UTR transaction reference.',
      });
      return;
    }

    setRegBusy(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        mobile: mobile.trim(),
        country,
        institution: institution.trim(),
        track,
        educationLevel,
        utr: utrCheck.normalized,
        receiptFileName: receiptFileName || undefined,
        receiptSizeBytes,
        editionId: activeEdition?.id ?? 'nexathon-2027-01',
        edition: activeEdition?.name ?? CHAMPIONSHIP_CONFIG.edition,
        fee: activeEdition?.entryFee ?? CHAMPIONSHIP_CONFIG.registrationFee,
        email: currentUser.email ?? '',
      };

      const res = await submitRegistrationToFirebase(currentUser, payload);
      if (res.error) {
        setRegMessage({ type: 'error', text: res.error });
      } else {
        await notifyAdminPaymentSubmitted(currentUser, payload.edition, payload.utr);
        setRegMessage({
          type: 'ok',
          text: `Registration recorded for ${payload.edition} (Record ID: ${res.key ?? 'pending'} · UTR: ${payload.utr}). Your 24-hour auto-block timer is paused while the administrator verifies your payment.`,
        });
        setUtr('');
        setReceiptFileName('');
        setReceiptSizeBytes(undefined);
        const fileEl = document.getElementById('reg-receipt') as HTMLInputElement | null;
        if (fileEl) fileEl.value = '';
        void fetchUserRegistrations(currentUser.uid).then(setMyRegistrations);
        onRefreshStanding();
      }
    } finally {
      setRegBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNotice('');

    if (!currentUser) {
      setProfileNotice('Sign in with Google to update your participant profile.');
      return;
    }

    if (
      profile.linkedin &&
      (!profile.linkedin.startsWith('https://') ||
        !profile.linkedin.toLowerCase().includes('linkedin'))
    ) {
      setProfileNotice('LinkedIn URL must start with https:// and belong to linkedin.com.');
      return;
    }
    if (
      profile.github &&
      (!profile.github.startsWith('https://') ||
        !profile.github.toLowerCase().includes('github'))
    ) {
      setProfileNotice('GitHub URL must start with https:// and belong to github.com.');
      return;
    }
    if (!isAdmin && sameCalendarMonth(profile.updatedAt)) {
      setProfileNotice('Profile records are editable once per calendar month.');
      return;
    }

    setProfileBusy(true);
    try {
      const updated = { ...profile, updatedAt: Date.now() };
      const saved = await saveProfileToFirebase(
        currentUser.uid,
        updated,
        currentUser.email ?? ''
      );
      if (saved) {
        setProfile(updated);
        setProfileNotice('Profile saved securely to your verified Google account.');
      } else {
        setProfileNotice(
          'Could not save profile to Firestore. Confirm firestore.rules are deployed.'
        );
      }
    } finally {
      setProfileBusy(false);
    }
  };

  return (
    <section
      id="register"
      className="scroll-mt-16 bg-[#FFFFFF] border-b border-[#E5DFD5] py-20 lg:py-24"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        {/* Heading + Google-Only Auth Control */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#E5DFD5] pb-8">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
              Google-Authenticated Global Entry
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[#0E1726] leading-tight">
              Secure your place in {activeEdition?.name ?? CHAMPIONSHIP_CONFIG.edition}.
            </h2>
            <p className="text-[15px] text-[#5E5850]">
              Supports up to {CHAMPIONSHIP_CONFIG.maxCapacityPerEdition.toLocaleString()}{' '}
              verified participants per monthly edition. Only Google accounts are permitted.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {currentUser ? (
              <>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdminDashboard}
                    className="px-4 py-2.5 text-xs font-semibold bg-[#E8CE82] text-[#0E1726] hover:bg-[#F2DD9B] rounded-sm cursor-pointer whitespace-nowrap"
                  >
                    Open Admin Dashboard
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border border-[#0E1726]/25 text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Log Off
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={authBusy}
                className="inline-flex items-center gap-2.5 px-5 py-2.5 text-xs font-semibold bg-[#FFFFFF] text-[#0E1726] border border-[#0E1726]/30 hover:border-[#0E1726] hover:bg-[#FAF8F4] rounded-sm cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <GoogleMark />
                {authBusy ? 'Opening Google…' : 'Continue with Google'}
              </button>
            )}
          </div>
        </div>

        {displayNotice && (
          <p className="text-xs leading-relaxed text-[#1E3A5F] bg-[#FAF8F4] border border-[#D8CEBE] px-4 py-3">
            {displayNotice}
          </p>
        )}

        {/* Live Global Bulletins */}
        {announcements.length > 0 && (
          <div className="bg-[#FAF8F4] border border-[#C9A24B]/45 px-5 py-4 space-y-1.5">
            <p className="text-[11px] font-mono tracking-[0.14em] text-[#8A611C]">
              OFFICIAL BULLETIN
            </p>
            <p className="text-sm font-semibold text-[#0E1726]">{announcements[0].title}</p>
            <p className="text-xs text-[#5E5850] leading-relaxed">
              {announcements[0].message}
            </p>
          </div>
        )}

        {/* 24-Hour Payment Deadline Countdown Banner */}
        {currentUser && standing && standing.statusLabel === 'unpaid_active' && (
          <div className="bg-[#FFF4E5] border border-[#E6B87A] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[#663C00]">
                24-Hour Payment Window Active — Auto-Block Protection
              </p>
              <p className="text-xs text-[#7A4A00]">
                Complete your {CHAMPIONSHIP_CONFIG.registrationFeeFormatted} UPI payment and
                submit the UTR before the timer ends. Unpaid accounts are permanently blocked
                after 24 hours with automatic reminders.
              </p>
            </div>
            <p className="font-mono text-xl font-medium text-[#663C00] tabular-nums shrink-0">
              {formatCountdown(standing.remainingMs)}
            </p>
          </div>
        )}

        {/* Portal Segmented Controls */}
        <div
          role="tablist"
          aria-label="Registration portal tabs"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#F1EDE5] rounded-sm w-fit max-w-full"
        >
          {(
            [
              ['register', 'Registration & UPI'],
              ['submissions', `My Registrations (${myRegistrations.length})`],
              [
                'notifications',
                `Notifications${notifications.filter((n) => !n.read).length ? ` (${notifications.filter((n) => !n.read).length})` : ''}`,
              ],
              ['profile', 'Participant Profile'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={`px-4 py-2 text-xs font-semibold transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === key
                  ? 'bg-[#FFFFFF] text-[#0E1726] shadow-xs'
                  : 'text-[#5E5850] hover:text-[#0E1726]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'register' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <aside className="lg:col-span-5 space-y-6">
              <div className="bg-[#0E1726] text-[#FAF8F4] p-6 sm:p-8 space-y-5 border border-[#0E1726]">
                <div className="flex items-start justify-between gap-4 border-b border-white/15 pb-4">
                  <div>
                    <p className="text-[11px] font-mono tracking-[0.14em] text-[#E8CE82]">
                      PAY VIA UPI
                    </p>
                    <p className="font-mono text-lg text-white mt-1 break-all">
                      {CHAMPIONSHIP_CONFIG.upiId}
                    </p>
                    <p className="text-xs text-[#D9CFC0] mt-1">
                      Fee: ₹{activeEdition?.entryFee ?? CHAMPIONSHIP_CONFIG.registrationFee} ·
                      Prize: ₹
                      {(
                        activeEdition?.prizeAmount ?? CHAMPIONSHIP_CONFIG.monthlyPrize
                      ).toLocaleString('en-IN')}{' '}
                      / mo
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#E8CE82]/50 text-[#E8CE82] hover:bg-[#E8CE82] hover:text-[#0E1726] transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy ID
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <div className="w-36 h-36 bg-white p-1.5 border border-[#E8CE82]/40 shrink-0 flex items-center justify-center">
                    {!qrFailed ? (
                      <img
                        src={CHAMPIONSHIP_CONFIG.upiQrPath}
                        alt={`UPI QR code for ${CHAMPIONSHIP_CONFIG.upiId}`}
                        onError={() => setQrFailed(true)}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <p className="text-[10px] font-mono text-[#0E1726] text-center p-2">
                        Pay directly to {CHAMPIONSHIP_CONFIG.upiId}
                      </p>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-[#D9CFC0]">
                    Scan using any UPI application to remit{' '}
                    <strong className="text-white">
                      ₹{activeEdition?.entryFee ?? CHAMPIONSHIP_CONFIG.registrationFee}
                    </strong>
                    , then record your UTR transaction reference after signing in with Google.
                  </p>
                </div>
              </div>

              <div className="bg-[#FAF8F4] border border-[#E5DFD5] p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0E1726]">Registration Schedule</p>
                  <span className="text-xs font-mono text-[#1E3A5F]">
                    {istStatus.statusLabel}
                  </span>
                </div>
                <dl className="space-y-2 text-xs text-[#5E5850] pt-1 border-t border-[#E5DFD5]">
                  <div className="flex justify-between gap-3 pt-2">
                    <dt>Opens</dt>
                    <dd className="text-[#141311] font-medium text-right">
                      {CHAMPIONSHIP_CONFIG.scheduleSummary.opens}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Closes</dt>
                    <dd className="text-[#141311] font-medium text-right">
                      {CHAMPIONSHIP_CONFIG.scheduleSummary.closes}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Capacity</dt>
                    <dd className="text-[#141311] font-mono font-medium text-right tabular-nums">
                      {(activeEdition?.maxCapacity ?? 5000).toLocaleString()} seats
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Maintenance Lock</dt>
                    <dd className="text-[#141311] font-medium text-right">
                      {CHAMPIONSHIP_CONFIG.scheduleSummary.maintenanceLock}
                    </dd>
                  </div>
                </dl>
              </div>
            </aside>

            {!currentUser ? (
              <div className="lg:col-span-7 bg-[#FAF8F4] border border-[#E5DFD5] p-8 sm:p-12 flex flex-col items-start justify-center space-y-6 min-h-[420px]">
                <Lock className="w-6 h-6 text-[#8A611C]" />
                <div className="space-y-2 max-w-lg">
                  <h3 className="font-serif text-3xl font-semibold text-[#0E1726]">
                    Google Sign-Up Required
                  </h3>
                  <p className="text-sm leading-relaxed text-[#5E5850]">
                    To protect one-person, one-entry integrity across up to 5,000 monthly
                    contenders, registration is strictly restricted to verified Google accounts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  disabled={authBusy}
                  className="inline-flex items-center gap-3 px-6 py-3.5 text-sm font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                >
                  <GoogleMark />
                  {authBusy ? 'Connecting to Google…' : 'Sign up / Sign in with Google'}
                </button>
                <p className="text-xs font-mono text-[#5E5850]">
                  Firebase Project: {firebaseProjectId}
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleRegistrationSubmit}
                className="lg:col-span-7 bg-[#FAF8F4] border border-[#E5DFD5] p-6 sm:p-8 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E5DFD5] text-xs">
                  <span className="text-[#5E5850]">Verified Google account</span>
                  <span className="font-mono font-medium text-[#0E1726]">
                    {currentUser.email}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="reg-edition"
                    className="block text-xs font-semibold text-[#141311] mb-1.5"
                  >
                    Championship Edition
                  </label>
                  <select
                    id="reg-edition"
                    value={selectedEditionId}
                    onChange={(e) => setSelectedEditionId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                  >
                    {availableEditions.map((ed) => (
                      <option key={ed.id} value={ed.id}>
                        {ed.name} · {ed.monthLabel} (Exam {ed.examDate})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      Full name (for records)
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      maxLength={80}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-mobile"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      Mobile / WhatsApp number
                    </label>
                    <input
                      id="reg-mobile"
                      type="tel"
                      required
                      maxLength={16}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="reg-country"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      Country / Region
                    </label>
                    <select
                      id="reg-country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                    >
                      {GLOBAL_COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="reg-institution"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      University / Organization
                    </label>
                    <input
                      id="reg-institution"
                      type="text"
                      maxLength={100}
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="reg-track"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      Preferred specialist track
                    </label>
                    <select
                      id="reg-track"
                      value={track}
                      onChange={(e) => setTrack(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                    >
                      {CHAMPIONSHIP_TRACKS.map((t) => (
                        <option key={t.id} value={t.name}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-edu"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      Education level
                    </label>
                    <select
                      id="reg-edu"
                      value={educationLevel}
                      onChange={(e) => setEducationLevel(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                    >
                      <option value="College / University">College / University</option>
                      <option value="School">School</option>
                      <option value="Graduate">Graduate</option>
                      <option value="Working Professional">Working Professional</option>
                      <option value="Independent learner">Independent learner</option>
                    </select>
                  </div>
                </div>

                <div className="border-t border-[#E5DFD5] pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="reg-utr"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      UPI UTR / transaction reference (Required)
                    </label>
                    <input
                      id="reg-utr"
                      type="text"
                      required
                      maxLength={24}
                      value={utr}
                      onChange={(e) => setUtr(e.target.value)}
                      placeholder="12-digit UPI UTR (e.g. 436528194027)"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                    />
                    <p
                      className={`mt-1 text-[11px] leading-snug ${
                        utr.trim().length === 0
                          ? 'text-[#5E5850]'
                          : validateUtr(utr).valid
                          ? 'text-[#1E5631]'
                          : 'text-[#8B261D]'
                      }`}
                    >
                      {utr.trim().length === 0
                        ? '12-digit numeric UPI UTR (or 16–22 char IMPS/NEFT). Fake or duplicate references are blocked.'
                        : validateUtr(utr).valid
                        ? `Valid ${validateUtr(utr).rail} reference format — duplicate check runs on submit.`
                        : validateUtr(utr).reason}
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="reg-receipt"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      Payment screenshot (Optional · max 2 MB)
                    </label>
                    <input
                      id="reg-receipt"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleReceiptChange}
                      className="w-full text-xs text-[#5E5850] file:mr-3 file:py-2 file:px-3 file:border file:border-[#D8CEBE] file:bg-[#FFFFFF] file:text-xs file:font-semibold file:text-[#0E1726] file:cursor-pointer"
                    />
                    <p className="mt-1 text-[11px] text-[#5E5850]">
                      {receiptFileName
                        ? `Selected: ${receiptFileName}`
                        : 'Optional — you can submit with your valid UTR alone.'}
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-3 text-xs text-[#5E5850] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={acceptedRules}
                    onChange={(e) => setAcceptedRules(e.target.checked)}
                    className="mt-0.5 accent-[#0E1726]"
                  />
                  <span>
                    I confirm that payment verification is manual and accept the{' '}
                    <a
                      href="#guidelines"
                      className="text-[#0E1726] underline underline-offset-2"
                    >
                      Terms, Competition Rules &amp; Privacy Policy
                    </a>
                    .
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={regBusy}
                  className="w-full py-3.5 px-5 text-sm font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                >
                  {regBusy
                    ? 'Submitting Entry…'
                    : 'Submit Registration for Verification'}
                </button>

                {regMessage && (
                  <p
                    className={`text-xs leading-relaxed p-3 border ${
                      regMessage.type === 'ok'
                        ? 'bg-[#FFFFFF] border-[#1E5631]/40 text-[#1E5631]'
                        : 'bg-[#FFFFFF] border-[#8B261D]/40 text-[#8B261D]'
                    }`}
                  >
                    {regMessage.text}
                  </p>
                )}
              </form>
            )}
          </div>
        )}

        {activeTab === 'submissions' && (
          <div className="bg-[#FAF8F4] border border-[#E5DFD5] p-6 sm:p-8 space-y-5">
            {!currentUser ? (
              <div className="space-y-4">
                <p className="text-sm text-[#5E5850]">
                  Sign in with Google to inspect your registration confirmation status and
                  scores.
                </p>
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 text-xs font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer"
                >
                  <GoogleMark />
                  Continue with Google
                </button>
              </div>
            ) : myRegistrations.length === 0 ? (
              <p className="text-sm text-[#5E5850]">
                No registrations found under {currentUser.email} yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E5DFD5] text-xs">
                {myRegistrations.map((reg) => (
                  <div
                    key={reg.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="font-semibold text-[#0E1726]">
                        {reg.edition} · {reg.track}
                      </p>
                      <p className="font-mono text-[#5E5850]">
                        UTR: {reg.utr} · {reg.country} · Ref {reg.id}
                      </p>
                      {reg.receiptNumber && (
                        <p className="font-mono text-[#1E5631]">
                          Official Receipt: {reg.receiptNumber}
                          {reg.verifiedAtDisplay ? ` · Verified ${reg.verifiedAtDisplay}` : ''}
                        </p>
                      )}
                      {reg.adminNote && (
                        <p className="text-[#1E3A5F]">Note: {reg.adminNote}</p>
                      )}
                    </div>
                    <div className="text-left sm:text-right font-mono space-y-1.5">
                      <p
                        className={`font-semibold ${
                          reg.paymentStatus === 'confirmed'
                            ? 'text-[#1E5631]'
                            : reg.paymentStatus === 'rejected'
                            ? 'text-[#8B261D]'
                            : 'text-[#8A611C]'
                        }`}
                      >
                        {reg.paymentStatus.replace('_', ' ').toUpperCase()}
                      </p>
                      <p className="text-[#5E5850]">Score: {reg.score || 'Pending'}</p>
                      {reg.paymentStatus === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => void downloadPaymentReceiptPdf(reg)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-sans font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] rounded-sm cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          Download Receipt PDF
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="max-w-3xl">
            <NotificationsCenter
              notifications={notifications}
              isAdmin={isAdmin}
              onMarkRead={onMarkRead}
              onMarkAllRead={onMarkAllRead}
              onSendTest={onSendTestNotification}
              onRefresh={onRefreshStanding}
              testBusy={testBusy}
            />
          </div>
        )}

        {activeTab === 'profile' &&
          (!currentUser ? (
            <div className="max-w-3xl bg-[#FAF8F4] border border-[#E5DFD5] p-8 sm:p-10 space-y-5">
              <Lock className="w-5 h-5 text-[#8A611C]" />
              <h3 className="font-serif text-2xl font-semibold text-[#0E1726]">
                Sign in with Google to manage your profile
              </h3>
              <p className="text-sm text-[#5E5850]">
                Certificate names and prize payout UPI IDs are strictly linked to your Google
                identity.
              </p>
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={authBusy}
                className="inline-flex items-center gap-2.5 px-5 py-3 text-xs font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer disabled:opacity-60"
              >
                <GoogleMark />
                Continue with Google
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleProfileSave}
              className="max-w-3xl bg-[#FAF8F4] border border-[#E5DFD5] p-6 sm:p-8 space-y-5"
            >
              <div className="border-b border-[#E5DFD5] pb-4">
                <h3 className="font-serif text-2xl font-semibold text-[#0E1726]">
                  Participant Recognition Record
                </h3>
                <p className="text-xs text-[#5E5850] mt-1">
                  Used for certificates, Letters of Recognition, and approved ₹11,000 payouts.
                  Editable once per calendar month.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  required
                  placeholder="Full name"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  className="px-3.5 py-2.5 text-sm bg-white border border-[#D8CEBE] rounded-sm"
                />
                <input
                  required
                  placeholder="Name on certificates & LOR"
                  value={profile.awardName}
                  onChange={(e) => setProfile({ ...profile, awardName: e.target.value })}
                  className="px-3.5 py-2.5 text-sm bg-white border border-[#D8CEBE] rounded-sm"
                />
                <input
                  required
                  type="tel"
                  placeholder="Mobile (+91...)"
                  value={profile.mobile}
                  onChange={(e) => setProfile({ ...profile, mobile: e.target.value })}
                  className="px-3.5 py-2.5 text-sm font-mono bg-white border border-[#D8CEBE] rounded-sm"
                />
                <input
                  placeholder="UPI ID for prize payout"
                  value={profile.upi}
                  onChange={(e) => setProfile({ ...profile, upi: e.target.value })}
                  className="px-3.5 py-2.5 text-sm font-mono bg-white border border-[#D8CEBE] rounded-sm"
                />
                <input
                  type="url"
                  placeholder="https://www.linkedin.com/in/..."
                  value={profile.linkedin}
                  onChange={(e) => setProfile({ ...profile, linkedin: e.target.value })}
                  className="px-3.5 py-2.5 text-sm bg-white border border-[#D8CEBE] rounded-sm"
                />
                <input
                  type="url"
                  placeholder="https://github.com/..."
                  value={profile.github}
                  onChange={(e) => setProfile({ ...profile, github: e.target.value })}
                  className="px-3.5 py-2.5 text-sm bg-white border border-[#D8CEBE] rounded-sm"
                />
              </div>
              <button
                type="submit"
                disabled={profileBusy}
                className="px-6 py-3 text-xs font-semibold bg-[#0E1726] text-white rounded-sm cursor-pointer disabled:opacity-60"
              >
                {profileBusy ? 'Saving…' : 'Save Participant Profile'}
              </button>
              {profileNotice && (
                <p className="text-xs text-[#1E3A5F] bg-white border border-[#D8CEBE] p-3">
                  {profileNotice}
                </p>
              )}
            </form>
          ))}
      </div>
    </section>
  );
}
