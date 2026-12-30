import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Copy, Lock, LogOut } from 'lucide-react';
import {
  CHAMPIONSHIP_CONFIG,
  CHAMPIONSHIP_TRACKS,
  type ISTStatus,
} from '../data/championship';
import {
  firebaseProjectId,
  isAdminEmail,
  loadProfileFromFirebase,
  saveProfileToFirebase,
  signOutAccount,
  submitRegistrationToFirebase,
  type ProfileData,
} from '../lib/firebase';

interface RegistrationPortalProps {
  currentUser: User | null;
  istStatus: ISTStatus;
  authNotice: string;
  authBusy: boolean;
  onGoogleSignIn: () => Promise<void>;
}

type PortalTab = 'register' | 'profile' | 'operations';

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
  istStatus,
  authNotice,
  authBusy,
  onGoogleSignIn,
}: RegistrationPortalProps) {
  const [activeTab, setActiveTab] = useState<PortalTab>('register');
  const [localNotice, setLocalNotice] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Registration form state
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [track, setTrack] = useState(CHAMPIONSHIP_TRACKS[0].name);
  const [educationLevel, setEducationLevel] = useState('College / University');
  const [utr, setUtr] = useState('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [regMessage, setRegMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [regBusy, setRegBusy] = useState(false);

  // Profile state
  const [profile, setProfile] = useState<ProfileData>({
    name: '',
    awardName: '',
    mobile: '',
    linkedin: '',
    github: '',
    upi: '',
  });
  const [profileNotice, setProfileNotice] = useState<string>('');
  const [profileBusy, setProfileBusy] = useState(false);

  const isAdmin = isAdminEmail(currentUser?.email);
  const displayNotice = localNotice || authNotice;

  useEffect(() => {
    if (!currentUser) return;
    setFullName((prev) => prev || currentUser.displayName || '');
    loadProfileFromFirebase(currentUser.uid).then((loaded) => {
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
  }, [currentUser]);

  const handleSignOut = async () => {
    setLocalNotice('');
    await signOutAccount();
    setLocalNotice('Signed out cleanly.');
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

    if (utr.trim().length < 6) {
      setRegMessage({
        type: 'error',
        text: 'Enter a valid UPI UTR / transaction reference number (minimum 6 characters).',
      });
      return;
    }

    setRegBusy(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        mobile: mobile.trim(),
        track,
        educationLevel,
        utr: utr.trim(),
        receiptFileName: receiptFileName || undefined,
        edition: CHAMPIONSHIP_CONFIG.edition,
        fee: CHAMPIONSHIP_CONFIG.registrationFee,
        email: currentUser.email ?? '',
      };

      const res = await submitRegistrationToFirebase(currentUser, payload);
      if (res.error) {
        setRegMessage({ type: 'error', text: res.error });
      } else {
        setRegMessage({
          type: 'ok',
          text: `Registration recorded for ${currentUser.email} (Record ID: ${res.key ?? 'pending'} · UTR: ${payload.utr}). Seat confirmation follows manual admin verification.`,
        });
        setUtr('');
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
    if (sameCalendarMonth(profile.updatedAt)) {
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
          'Could not save profile to Firestore. Confirm Firestore rules permit user writes.'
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
        {/* Section Heading + Google-Only Auth Control */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#E5DFD5] pb-8">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
              Google-Authenticated Registration
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[#0E1726] leading-tight">
              Secure your place in {CHAMPIONSHIP_CONFIG.edition}.
            </h2>
            <p className="text-[15px] text-[#5E5850]">
              Only verified Google accounts are permitted to sign up, submit registrations,
              and compete for the {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} monthly prize.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {currentUser ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-right">
                  <p className="text-xs font-semibold text-[#0E1726]">
                    {currentUser.displayName ?? 'Verified Participant'}
                  </p>
                  <p className="text-[11px] font-mono text-[#5E5850]">
                    {currentUser.email}
                    {isAdmin ? ' · Admin' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold border border-[#0E1726]/25 text-[#0E1726] hover:bg-[#F1EDE5] transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={authBusy}
                className="inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-xs font-semibold bg-[#FFFFFF] text-[#0E1726] border border-[#0E1726]/30 hover:border-[#0E1726] hover:bg-[#FAF8F4] transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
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
            {currentUser && isAdmin ? ' · Administrator access enabled.' : ''}
          </p>
        )}

        {/* Portal Segmented Controls */}
        <div
          role="tablist"
          aria-label="Registration portal tabs"
          className="inline-flex items-center p-1 bg-[#F1EDE5] rounded-sm"
        >
          {(
            [
              ['register', 'Registration & UPI'],
              ['profile', 'Participant Profile'],
              ['operations', isAdmin ? 'Admin Console' : 'Edition Overview'],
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
            {/* Left Payment & Schedule Column */}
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
                      Entry fee: {CHAMPIONSHIP_CONFIG.registrationFeeFormatted} · Prize:{' '}
                      {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} / mo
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
                  <div className="w-36 h-36 bg-white p-1.5 border border-[#E8CE82]/40 shrink-0">
                    <img
                      src={CHAMPIONSHIP_CONFIG.upiQrPath}
                      alt={`UPI QR code for ${CHAMPIONSHIP_CONFIG.upiId}`}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <p className="text-xs leading-relaxed text-[#D9CFC0]">
                    Scan using any UPI application to remit{' '}
                    <strong className="text-white">
                      {CHAMPIONSHIP_CONFIG.registrationFeeFormatted}
                    </strong>
                    , then record your 12-digit UTR reference number after signing in with
                    Google.
                  </p>
                </div>
              </div>

              {/* IST Schedule Rules */}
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
                    <dt>Maintenance Lock</dt>
                    <dd className="text-[#141311] font-medium text-right">
                      {CHAMPIONSHIP_CONFIG.scheduleSummary.maintenanceLock}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Payment Reminders</dt>
                    <dd className="text-[#141311] font-medium text-right">
                      {CHAMPIONSHIP_CONFIG.scheduleSummary.reminders}
                    </dd>
                  </div>
                </dl>
              </div>
            </aside>

            {/* Right Entry Form — Strictly gated to Google Sign-In */}
            {!currentUser ? (
              <div className="lg:col-span-7 bg-[#FAF8F4] border border-[#E5DFD5] p-8 sm:p-12 flex flex-col items-start justify-center space-y-6 min-h-[380px]">
                <Lock className="w-6 h-6 text-[#8A611C]" />
                <div className="space-y-2 max-w-lg">
                  <h3 className="font-serif text-3xl font-semibold text-[#0E1726]">
                    Google Sign-Up Required
                  </h3>
                  <p className="text-sm leading-relaxed text-[#5E5850]">
                    To guarantee one-person, one-entry integrity, registration is strictly
                    restricted to verified Google accounts. No password sign-up or guest
                    registration is permitted.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  disabled={authBusy}
                  className="inline-flex items-center justify-center gap-3 px-6 py-3.5 text-sm font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                >
                  <GoogleMark />
                  {authBusy ? 'Connecting to Google…' : 'Sign up / Sign in with Google'}
                </button>

                <p className="text-xs font-mono text-[#5E5850]">
                  Authenticated via Firebase project: {firebaseProjectId}
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleRegistrationSubmit}
                className="lg:col-span-7 bg-[#FAF8F4] border border-[#E5DFD5] p-6 sm:p-8 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E5DFD5] text-xs">
                  <span className="text-[#5E5850]">Signed in with Google as</span>
                  <span className="font-mono font-medium text-[#0E1726]">
                    {currentUser.email}
                  </span>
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
                      placeholder="Your legal full name"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-mobile"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      Mobile number
                    </label>
                    <input
                      id="reg-mobile"
                      type="tel"
                      required
                      maxLength={15}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FFFFFF] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                    >
                      <option value="College / University">College / University</option>
                      <option value="School">School</option>
                      <option value="Graduate">Graduate</option>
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
                      UPI UTR / transaction reference
                    </label>
                    <input
                      id="reg-utr"
                      type="text"
                      required
                      value={utr}
                      onChange={(e) => setUtr(e.target.value)}
                      placeholder="e.g. 701234567890"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FFFFFF] border border-[#D8CEBE] text-[#0E1726] rounded-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-receipt"
                      className="block text-xs font-semibold text-[#141311] mb-1.5"
                    >
                      Receipt screenshot (optional)
                    </label>
                    <input
                      id="reg-receipt"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) =>
                        setReceiptFileName(e.target.files?.[0]?.name ?? '')
                      }
                      className="w-full text-xs text-[#5E5850] file:mr-3 file:py-2 file:px-3 file:border file:border-[#D8CEBE] file:bg-[#FFFFFF] file:text-xs file:font-semibold file:text-[#0E1726] file:cursor-pointer"
                    />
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

        {activeTab === 'profile' &&
          (!currentUser ? (
            <div className="max-w-3xl bg-[#FAF8F4] border border-[#E5DFD5] p-8 sm:p-10 space-y-5">
              <Lock className="w-5 h-5 text-[#8A611C]" />
              <h3 className="font-serif text-2xl font-semibold text-[#0E1726]">
                Sign in with Google to manage your profile
              </h3>
              <p className="text-sm text-[#5E5850]">
                Participant profiles, certificate name spellings, and prize payout UPI IDs
                are strictly bound to your verified Google account.
              </p>
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={authBusy}
                className="inline-flex items-center gap-2.5 px-5 py-3 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
              >
                <GoogleMark />
                {authBusy ? 'Opening Google…' : 'Continue with Google'}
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
                  Used for certificates, Letters of Recognition, and approved{' '}
                  {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} prize payouts. Editable once per
                  calendar month.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#141311] mb-1.5">
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141311] mb-1.5">
                    Name on certificates &amp; LOR
                  </label>
                  <input
                    type="text"
                    required
                    value={profile.awardName}
                    onChange={(e) => setProfile({ ...profile, awardName: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141311] mb-1.5">
                    Mobile number
                  </label>
                  <input
                    type="tel"
                    required
                    value={profile.mobile}
                    onChange={(e) => setProfile({ ...profile, mobile: e.target.value })}
                    placeholder="+91 9876543210"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141311] mb-1.5">
                    UPI ID for prize payout
                  </label>
                  <input
                    type="text"
                    value={profile.upi}
                    onChange={(e) => setProfile({ ...profile, upi: e.target.value })}
                    placeholder="name@bank"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141311] mb-1.5">
                    LinkedIn profile URL
                  </label>
                  <input
                    type="url"
                    value={profile.linkedin}
                    onChange={(e) => setProfile({ ...profile, linkedin: e.target.value })}
                    placeholder="https://www.linkedin.com/in/your-name"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141311] mb-1.5">
                    GitHub profile URL
                  </label>
                  <input
                    type="url"
                    value={profile.github}
                    onChange={(e) => setProfile({ ...profile, github: e.target.value })}
                    placeholder="https://github.com/username"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#D8CEBE] rounded-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={profileBusy}
                className="px-6 py-3 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
              >
                {profileBusy ? 'Saving…' : 'Save Participant Profile'}
              </button>

              {profileNotice && (
                <p className="text-xs text-[#1E3A5F] bg-[#FFFFFF] border border-[#D8CEBE] p-3">
                  {profileNotice}
                </p>
              )}
            </form>
          ))}

        {activeTab === 'operations' && (
          <div className="bg-[#FAF8F4] border border-[#E5DFD5] p-6 sm:p-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5DFD5] pb-5">
              <div>
                <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0E1726]">
                  {isAdmin
                    ? 'Administrator Operations Ledger'
                    : 'Edition Lifecycle Overview'}
                </h3>
                <p className="text-xs text-[#5E5850] mt-1">
                  {isAdmin
                    ? `Signed in via Google as ${currentUser?.email}. Connected to ${firebaseProjectId}.`
                    : `Five structured milestones from Google sign-up through ${CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} award disbursement.`}
                </p>
              </div>
              <span className="text-xs font-mono text-[#8A611C]">
                {CHAMPIONSHIP_CONFIG.edition}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                ['01', 'Sign Up', '1st–25th · Google Auth Only'],
                ['02', 'Verify', '₹199 UPI UTR manual review'],
                ['03', 'Compete', '180-minute sitting on 31 Jan 2027'],
                ['04', 'Evaluate', 'Automated + human integrity review'],
                ['05', 'Recognise', `${CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} + Certificate + LOR`],
              ].map(([idx, title, desc]) => (
                <div
                  key={idx}
                  className="bg-[#FFFFFF] border border-[#E5DFD5] p-5 space-y-2"
                >
                  <p className="font-mono text-xs text-[#8A611C] tabular-nums">{idx}.</p>
                  <p className="font-serif text-xl font-semibold text-[#0E1726]">{title}</p>
                  <p className="text-xs leading-relaxed text-[#5E5850]">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
