import { CHAMPIONSHIP_CONFIG } from '../data/championship';

interface FooterProps {
  onNavigate: (sectionId: string) => void;
  onOpenMobileApp: () => void;
  onReplayCurtain: () => void;
}

export function Footer({ onNavigate, onOpenMobileApp, onReplayCurtain }: FooterProps) {
  return (
    <footer className="no-print bg-[#0E1726] text-[#D9CFC0]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12 flex flex-col md:flex-row md:items-center justify-between gap-8">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <img
              src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
              alt="SarlaYash Blessings official seal"
              className="w-10 h-10 rounded-full object-contain shrink-0"
            />
            <p className="font-serif text-2xl font-bold tracking-[0.06em] text-white">
              NEXATHON
            </p>
          </div>
          <p className="text-xs text-[#E8CE82]">
            {CHAMPIONSHIP_CONFIG.fullTitle} · {CHAMPIONSHIP_CONFIG.poweredBy}
          </p>
          <p className="text-xs text-[#C9C0B1]">
            {CHAMPIONSHIP_CONFIG.tagline} · {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted}{' '}
            Monthly Championship Grant
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#D9CFC0]"
        >
          {[
            ['championship', 'Championship'],
            ['tracks', 'Tracks'],
            ['honors', 'Honors'],
            ['credentials', 'Credentials'],
            ['register', 'Register'],
            ['guidelines', 'Terms & Privacy'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={onOpenMobileApp}
            className="text-[#E8CE82] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Mobile App
          </button>
          <button
            type="button"
            onClick={onReplayCurtain}
            className="text-[#E8CE82] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Royal Curtain
          </button>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#B8AEA0]">
          <span>© 2027 {CHAMPIONSHIP_CONFIG.fullTitle}. All rights reserved.</span>
          <span className="font-mono">
            Inaugural Edition: {CHAMPIONSHIP_CONFIG.editionDate}
          </span>
        </div>
      </div>
    </footer>
  );
}
