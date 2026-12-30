import { useState } from 'react';
import { Download, Lock } from 'lucide-react';
import {
  CHAMPIONSHIP_CONFIG,
  OFFICIAL_BADGES,
  type CredentialRecord,
  type ISTStatus,
  type OfficialBadge,
} from '../data/championship';
import {
  DigitalBadgeArtifact,
  type BaseAccountSession,
} from '../domain/NexathonOOP';
import { downloadBadgePng, downloadBannerPng } from '../lib/exporters';
import { OfficialBadgeMark } from './OfficialBadgeMark';

interface HonorsSectionProps {
  session: BaseAccountSession;
  issuedCredentials: CredentialRecord[];
  istStatus: ISTStatus;
}

export function HonorsSection({
  session,
  issuedCredentials,
  istStatus,
}: HonorsSectionProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const canDownloadBanner = session.canDownloadSpecimenArt();

  const handleBannerDownload = async () => {
    if (!canDownloadBanner) return;
    setBusyId('banner');
    try {
      await downloadBannerPng();
    } finally {
      setBusyId(null);
    }
  };

  const handleBadgeDownload = async (
    badge: OfficialBadge,
    matchingIssued?: CredentialRecord
  ) => {
    const artifact = new DigitalBadgeArtifact(badge, matchingIssued);
    if (!artifact.isUnlockedFor(session, issuedCredentials)) return;
    setBusyId(badge.id);
    try {
      await downloadBadgePng(
        badge,
        matchingIssued?.issuedAtDisplay ?? `${istStatus.formattedClock} IST`
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      id="honors"
      className="scroll-mt-16 bg-[#0E1726] text-[#FAF8F4] border-b border-[#1E2E46] py-20 lg:py-24"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-16">
        {/* Monthly Purse Header & Schedule */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end border-b border-white/15 pb-12">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-medium tracking-[0.14em] text-[#E8CE82]">
              The Monthly Honor · {CHAMPIONSHIP_CONFIG.edition}
            </p>
            <h2 className="font-serif text-4xl sm:text-5xl font-semibold text-white leading-[1.06]">
              {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} awarded every month to verified excellence.
            </h2>
            <p className="text-[15px] leading-relaxed text-[#D9CFC0] max-w-2xl">
              Each monthly cycle culminates in one decisive champion receiving a direct UPI
              prize grant of {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted}, permanent listing on
              the public verification register, a signed Letter of Recognition, and official
              credential artwork ready for LinkedIn and academic portfolios.
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-6 sm:pl-6 lg:border-l lg:border-white/15">
            <div>
              <p className="text-xs text-[#C9C0B1]">Monthly Grand Purse</p>
              <p className="font-mono text-2xl sm:text-3xl font-medium text-[#E8CE82] tabular-nums mt-1">
                {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted}
              </p>
              <p className="text-xs text-[#D9CFC0] mt-1">Single-champion payout</p>
            </div>
            <div>
              <p className="text-xs text-[#C9C0B1]">Annual Commitment</p>
              <p className="font-mono text-2xl sm:text-3xl font-medium text-white tabular-nums mt-1">
                {CHAMPIONSHIP_CONFIG.annualPurseFormatted}
              </p>
              <p className="text-xs text-[#D9CFC0] mt-1">12 monthly editions</p>
            </div>
          </div>
        </div>

        {/* Official Promotional Championship Banner */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium tracking-[0.14em] text-[#E8CE82]">
                Official Championship Banner
              </p>
              <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-1">
                Edition keynote artwork (1600 × 900 PNG)
              </h3>
            </div>
            {canDownloadBanner ? (
              <button
                type="button"
                onClick={handleBannerDownload}
                disabled={busyId === 'banner'}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#E8CE82] text-[#0E1726] hover:bg-[#F3DE9E] transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {busyId === 'banner' ? 'Rendering Banner…' : 'Download Official Banner'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-white/20 text-[#D9CFC0] rounded-sm whitespace-nowrap shrink-0">
                <Lock className="w-3.5 h-3.5 text-[#E8CE82]" />
                Admin-Only Official Export
              </span>
            )}
          </div>

          <div className="relative overflow-hidden border border-[#C9A24B]/45 bg-[#0B1220] aspect-[16/9] max-h-[460px] w-full">
            <img
              src={CHAMPIONSHIP_CONFIG.assets.bannerBackdrop}
              alt="Official NEXATHON championship banner artwork with gold astrolabe geometry on midnight navy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0E1726]/95 via-[#0E1726]/75 to-transparent"
              aria-hidden="true"
            />
            <div className="absolute inset-0 p-6 sm:p-10 lg:p-14 flex flex-col justify-between max-w-2xl">
              <div className="flex items-center gap-3">
                <img
                  src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
                  alt="SarlaYash Blessings official seal"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 sm:w-12 sm:h-12 rounded-full object-contain shrink-0"
                />
                <p className="text-[10px] sm:text-xs font-medium tracking-[0.18em] text-[#E8CE82]">
                  {CHAMPIONSHIP_CONFIG.fullTitle} · {CHAMPIONSHIP_CONFIG.poweredBy}
                </p>
              </div>

              <div className="space-y-3">
                <p className="font-serif text-3xl sm:text-5xl lg:text-6xl font-semibold text-white leading-[1.02]">
                  Aptitude to <span className="italic text-[#E8CE82]">Algorithms.</span>
                </p>
                <p className="text-xs sm:text-sm text-[#E5DFD5] leading-relaxed max-w-lg hidden sm:block">
                  India’s monthly career-readiness championship honoring analytical discipline,
                  engineering craft, and executive clarity.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-[#E8CE82]/35 pt-4 text-white">
                <div>
                  <p className="text-[10px] tracking-[0.12em] text-[#E8CE82]">MONTHLY PRIZE</p>
                  <p className="font-mono text-base sm:text-xl font-medium tabular-nums">
                    {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] tracking-[0.12em] text-[#E8CE82]">EDITION</p>
                  <p className="font-mono text-base sm:text-xl font-medium tabular-nums">
                    31 Jan 2027
                  </p>
                </div>
                <div>
                  <p className="text-[10px] tracking-[0.12em] text-[#E8CE82]">ENTRY</p>
                  <p className="font-mono text-base sm:text-xl font-medium tabular-nums">
                    {CHAMPIONSHIP_CONFIG.registrationFeeFormatted}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Official Digital Badges Collection */}
        <div className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-t border-white/15 pt-10">
            <div>
              <p className="text-xs font-medium tracking-[0.14em] text-[#E8CE82]">
                Official Digital Insignia
              </p>
              <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-white mt-1">
                Four tiers of verified distinction.
              </h3>
            </div>
            <p className="text-sm text-[#D9CFC0] max-w-md">
              Download high-resolution 1080 × 1080 PNG medallions prepared for candidate
              profiles, portfolios, and announcements.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {OFFICIAL_BADGES.map((badge) => {
              const matchingIssued = issuedCredentials.find(
                (rec) =>
                  rec.status === 'valid' &&
                  (rec.badgeTier === badge.id ||
                    rec.title.toLowerCase().includes(badge.id))
              );
              const badgeArtifact = new DigitalBadgeArtifact(badge, matchingIssued);
              const isUnlocked = badgeArtifact.isUnlockedFor(session, issuedCredentials);

              return (
                <div
                  key={badge.id}
                  className="bg-[#131F33] border border-white/12 p-6 flex flex-col items-center text-center justify-between gap-5"
                >
                  <div className="relative">
                    <div className={isUnlocked ? '' : 'opacity-70'}>
                      <OfficialBadgeMark badge={badge} size={160} />
                    </div>
                    {!isUnlocked && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono bg-[#0E1726]/90 border border-[#E8CE82]/50 text-[#E8CE82]">
                          <Lock className="w-3 h-3" />
                          LOCKED
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="font-serif text-2xl font-semibold text-white">
                      {badge.title}
                    </h4>
                    <p className="text-xs font-mono text-[#E8CE82]">{badge.subtitle}</p>
                    <p className="text-xs leading-relaxed text-[#D9CFC0] pt-1">
                      {badge.criteria}
                    </p>
                  </div>

                  <div className="w-full pt-3 border-t border-white/10 space-y-3">
                    <p className="text-[11px] font-mono text-[#C9C0B1]">
                      {isUnlocked
                        ? matchingIssued?.issuedAtDisplay ?? `${istStatus.formattedClock} IST`
                        : 'Locked until Admin Issuance'}
                    </p>
                    {isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => void handleBadgeDownload(badge, matchingIssued)}
                        disabled={busyId === badge.id}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold border border-[#E8CE82]/45 text-[#E8CE82] hover:bg-[#E8CE82] hover:text-[#0E1726] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {busyId === badge.id ? 'Exporting…' : 'Download Badge PNG'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-medium border border-white/15 text-[#A7B2C2] rounded-sm cursor-not-allowed"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Pending Admin Issuance
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
