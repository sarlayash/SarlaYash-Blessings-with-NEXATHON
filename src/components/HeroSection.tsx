import { ArrowUpRight, Play, Smartphone } from 'lucide-react';
import { CHAMPIONSHIP_CONFIG, type ISTStatus } from '../data/championship';
import { PWAInstallButton } from './PWAInstallButton';

interface HeroSectionProps {
  istStatus: ISTStatus;
  onNavigate: (sectionId: string) => void;
  onOpenTutorial: () => void;
  onOpenMobileApp: () => void;
}

export function HeroSection({
  istStatus,
  onNavigate,
  onOpenTutorial,
  onOpenMobileApp,
}: HeroSectionProps) {
  return (
    <section id="top" className="relative bg-[#FAF8F4] border-b border-[#E5DFD5]">
      {/* Split Hero Composition */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-12 lg:pt-16 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-6">
              <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
                {CHAMPIONSHIP_CONFIG.fullTitle} · {CHAMPIONSHIP_CONFIG.poweredBy}
              </p>

              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.75rem] font-semibold text-[#0E1726] leading-[1.04] tracking-[-0.015em]">
                India’s monthly championship of merit &amp; precision.
              </h1>

              <p className="text-base sm:text-[17px] leading-[1.68] text-[#5E5850] max-w-xl">
                Compete across quantitative aptitude, specialist software engineering tracks,
                and executive communication in one disciplined 180-minute arena. Every month,
                one verified champion claims the{' '}
                <strong className="font-semibold text-[#0E1726]">
                  {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} grant
                </strong>{' '}
                alongside QR-verifiable national credentials.
              </p>
            </div>

            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Enter {CHAMPIONSHIP_CONFIG.edition}
                  <ArrowUpRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('credentials')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0E1726] border border-[#0E1726]/25 hover:border-[#0E1726] hover:bg-[#F1EDE5] transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Preview Certificate &amp; Badges
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#5E5850] pt-1">
                <span>Aptitude to Algorithms</span>
                <span aria-hidden="true">·</span>
                <span>Up to 5,000 Monthly Contenders</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenTutorial}
                  className="inline-flex items-center gap-1.5 font-medium text-[#8A611C] hover:text-[#0E1726] transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Intro Video (EN / हिन्दी / Hinglish)
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenMobileApp}
                  className="inline-flex items-center gap-1.5 font-medium text-[#1E3A5F] hover:text-[#0E1726] transition-colors cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Mobile App View
                </button>
                <PWAInstallButton compact />
              </div>
            </div>
          </div>

          {/* Right Monumental Visual Anchor */}
          <div className="lg:col-span-6 relative min-h-[340px] lg:min-h-[460px] overflow-hidden bg-[#0E1726] border border-[#D8CEBE]">
            <img
              src={CHAMPIONSHIP_CONFIG.assets.heroHall}
              alt="Grand architectural hall illuminated in deep midnight slate and burnished champagne gold"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#0E1726]/90 via-[#0E1726]/25 to-transparent"
              aria-hidden="true"
            />

            {/* Editorial Caption anchored to bottom of media frame */}
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 flex items-end justify-between gap-6">
              <div className="min-w-0">
                <p className="text-[11px] font-mono tracking-[0.14em] text-[#E8CE82]">
                  INAUGURAL EDITION · {CHAMPIONSHIP_CONFIG.edition}
                </p>
                <p className="font-serif text-2xl sm:text-3xl font-semibold text-white leading-tight mt-1">
                  {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} Monthly Champion Grant
                </p>
                <p className="text-xs text-[#E5DFD5] mt-1">
                  Signed Certificate · Letter of Recognition · Digital Seal
                </p>
              </div>
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-[#E8CE82] shrink-0 bg-[#0E1726]">
                <img
                  src={CHAMPIONSHIP_CONFIG.assets.goldSeal}
                  alt="Official NEXATHON gold and midnight sapphire seal"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width 4-Column Operational Utility Strip */}
      <div className="border-t border-[#E5DFD5] bg-[#FFFFFF]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5DFD5]">
          <div className="py-5 sm:pr-6">
            <p className="text-xs text-[#5E5850]">Next Championship</p>
            <p className="mt-1 font-mono text-lg font-medium text-[#0E1726] tabular-nums">
              {CHAMPIONSHIP_CONFIG.editionDate}
            </p>
            <p className="mt-0.5 text-xs text-[#5E5850]">Closes 25th · 6:00 PM IST</p>
          </div>

          <div className="py-5 sm:px-6">
            <p className="text-xs text-[#5E5850]">Monthly Champion Prize</p>
            <p className="mt-1 font-mono text-lg font-medium text-[#8A611C] tabular-nums">
              {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} / month
            </p>
            <p className="mt-0.5 text-xs text-[#5E5850]">
              {CHAMPIONSHIP_CONFIG.annualPurseFormatted} annual commitment
            </p>
          </div>

          <div className="py-5 sm:pr-6 lg:px-6">
            <p className="text-xs text-[#5E5850]">Registration Fee</p>
            <p className="mt-1 font-mono text-lg font-medium text-[#0E1726] tabular-nums">
              {CHAMPIONSHIP_CONFIG.registrationFeeFormatted} per contender
            </p>
            <p className="mt-0.5 text-xs text-[#5E5850]">
              UPI manual verification via UTR
            </p>
          </div>

          <div className="py-5 sm:pl-6">
            <p className="text-xs font-medium text-[#8A611C]">Live Date &amp; Time (IST)</p>
            <p className="mt-1 font-mono text-sm font-medium text-[#0E1726] tabular-nums">
              {istStatus.formattedClock} IST
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#1E3A5F]">
              {istStatus.statusLabel}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
