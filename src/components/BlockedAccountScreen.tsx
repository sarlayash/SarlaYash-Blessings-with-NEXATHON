import { LogOut, ShieldAlert } from 'lucide-react';
import { CHAMPIONSHIP_CONFIG } from '../data/championship';
import type { LearnerStanding } from '../lib/lifecycle';

interface BlockedAccountScreenProps {
  standing: LearnerStanding;
  onSignOut: () => void;
}

export function BlockedAccountScreen({ standing, onSignOut }: BlockedAccountScreenProps) {
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAF6EE] flex items-center justify-center p-5">
      <div className="max-w-lg w-full bg-[#FFFFFF] border border-[#D8CEBE] rounded-2xl p-6 sm:p-10 space-y-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <img
              src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
              alt="SarlaYash Blessings official seal"
              className="w-12 h-12 rounded-full object-contain shrink-0"
            />
            <ShieldAlert className="w-7 h-7 text-[#8B261D]" />
          </div>
          <p className="text-xs font-mono tracking-[0.14em] text-[#8B261D]">
            ACCOUNT PERMANENTLY BLOCKED
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0E1726]">
            Access suspended due to missed 24-hour payment window.
          </h1>
        </div>

        <p className="text-sm leading-relaxed text-[#5E5850]">
          {standing.blockedReason ||
            'Payment was not completed within 24 hours of your initial Google sign-up. Under NEXATHON fair-entry policy, unpaid accounts are permanently blocked.'}
        </p>

        <dl className="border-y border-[#E5DFD5] py-4 space-y-2 text-xs">
          <div className="flex justify-between gap-4">
            <dt className="text-[#5E5850]">Account</dt>
            <dd className="font-mono text-[#0E1726] truncate">{standing.email}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[#5E5850]">Signed Up (IST)</dt>
            <dd className="font-mono text-[#0E1726] tabular-nums">{fmt(standing.signupAtMs)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[#5E5850]">24-Hour Deadline (IST)</dt>
            <dd className="font-mono text-[#8B261D] tabular-nums">
              {fmt(standing.paymentDeadlineMs)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-[#5E5850]">Reference ID</dt>
            <dd className="font-mono text-[#0E1726] truncate">{standing.uid}</dd>
          </div>
        </dl>

        <p className="text-xs text-[#5E5850] leading-relaxed">
          If you already transferred {CHAMPIONSHIP_CONFIG.registrationFeeFormatted} before
          the deadline, contact administration at{' '}
          <span className="font-mono text-[#0E1726]">{CHAMPIONSHIP_CONFIG.adminEmail}</span>{' '}
          with your UTR receipt and reference ID for manual review.
        </p>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 bg-[#0E1726] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Log Off
        </button>
      </div>
    </div>
  );
}
