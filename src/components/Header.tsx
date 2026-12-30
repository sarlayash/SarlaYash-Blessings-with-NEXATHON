import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { CHAMPIONSHIP_CONFIG } from '../data/championship';
import type { BaseAccountSession } from '../domain/NexathonOOP';

interface HeaderProps {
  session: BaseAccountSession;
  adminViewActive: boolean;
  onNavigate: (sectionId: string) => void;
  onAuthAction: () => void;
  onOpenAdmin: () => void;
  onLogOff: () => void;
}

const NAV_LINKS = [
  { id: 'championship', label: 'Championship' },
  { id: 'tracks', label: 'Tracks' },
  { id: 'honors', label: 'Honors' },
  { id: 'credentials', label: 'Credentials' },
  { id: 'guidelines', label: 'Guidelines' },
];

export function Header({
  session,
  adminViewActive,
  onNavigate,
  onAuthAction,
  onOpenAdmin,
  onLogOff,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (id: string) => {
    setMobileOpen(false);
    onNavigate(id);
  };

  const isSignedIn = session.isAuthenticated;
  const isAdmin = session.canAccessAdminConsole();
  const primaryLabel = session.getPrimaryActionLabel(adminViewActive);

  const handlePrimaryClick = () => {
    setMobileOpen(false);
    if (isAdmin) {
      if (adminViewActive) {
        onNavigate('top');
      } else {
        onOpenAdmin();
      }
      return;
    }
    if (isSignedIn) {
      handleLink('register');
    } else {
      onAuthAction();
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E5DFD5]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Official locked logo mark + brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleLink('top');
          }}
          className="inline-flex items-center gap-2.5 font-serif text-2xl font-bold tracking-[0.06em] text-[#0E1726] whitespace-nowrap shrink-0"
        >
          <img
            src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
            alt="SarlaYash Blessings official seal"
            className="w-9 h-9 rounded-full object-contain shrink-0"
          />
          <span>NEXATHON</span>
        </a>

        {/* Zone 2: 5 concise single-line text links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5E5850]"
        >
          {NAV_LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => handleLink(link.id)}
              className="hover:text-[#0E1726] transition-colors whitespace-nowrap shrink-0 cursor-pointer relative py-1 after:absolute after:left-0 after:right-0 after:bottom-0 after:h-px after:bg-[#9A6F26] after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left"
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Contextual CTA + Log Off when signed in */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrimaryClick}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2 text-xs font-semibold tracking-[0.04em] bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] transition-colors whitespace-nowrap shrink-0 cursor-pointer rounded-sm"
          >
            {primaryLabel}
          </button>
          {isSignedIn && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onLogOff();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#0E1726]/25 text-[#0E1726] hover:bg-[#F1EDE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer rounded-sm"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log Off
            </button>
          )}
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#0E1726] hover:bg-[#F1EDE5] transition-colors rounded-sm cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E5DFD5] bg-[#FAF8F4] px-5 py-4 space-y-2">
          {NAV_LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => handleLink(link.id)}
              className="block w-full text-left py-2.5 text-sm font-medium text-[#141311] border-b border-[#E5DFD5]/60 last:border-b-0 cursor-pointer"
            >
              {link.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handlePrimaryClick}
            className="mt-2 w-full py-3 text-sm font-semibold bg-[#0E1726] text-[#FAF8F4] rounded-sm cursor-pointer"
          >
            {primaryLabel}
          </button>
          {isSignedIn && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onLogOff();
              }}
              className="w-full py-2.5 text-sm font-semibold border border-[#0E1726]/30 text-[#0E1726] rounded-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Log Off
            </button>
          )}
        </div>
      )}
    </header>
  );
}
