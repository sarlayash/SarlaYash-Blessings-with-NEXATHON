import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_EDITIONS,
  getISTStatus,
  type EditionRecord,
  type ISTStatus,
} from './data/championship';
import {
  fetchEditions,
  isVerifiedAdmin,
  signInWithGoogleAccount,
  subscribeToAuth,
} from './lib/firebase';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { TracksSection } from './components/TracksSection';
import { HonorsSection } from './components/HonorsSection';
import { CredentialsStudio } from './components/CredentialsStudio';
import { RegistrationPortal } from './components/RegistrationPortal';
import { GuidelinesSection } from './components/GuidelinesSection';
import { Footer } from './components/Footer';
import { TutorialModal } from './components/TutorialModal';
import { AdminDashboard } from './components/AdminDashboard';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authNotice, setAuthNotice] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [editions, setEditions] = useState<EditionRecord[]>(DEFAULT_EDITIONS);
  const [istStatus, setIstStatus] = useState<ISTStatus>(() => getISTStatus());
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [initialVerifyId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('verify') ?? '';
  });

  const isAdmin = isVerifiedAdmin(currentUser);

  // Subscribe to Firebase Google Auth — auto-load Admin Dashboard for kapilnarula27july@gmail.com
  useEffect(() => {
    const unsubscribe = subscribeToAuth((user) => {
      setCurrentUser(user);
      if (isVerifiedAdmin(user) && !initialVerifyId) {
        setShowAdminDashboard(true);
      } else if (!user) {
        setShowAdminDashboard(false);
      }
    });
    return () => unsubscribe();
  }, [initialVerifyId]);

  useEffect(() => {
    void fetchEditions().then(setEditions);
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setIstStatus(getISTStatus());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!initialVerifyId) return;
    setShowAdminDashboard(false);
    const timer = window.setTimeout(() => {
      document.getElementById('credentials')?.scrollIntoView({ behavior: 'smooth' });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [initialVerifyId]);

  const handleNavigate = useCallback((sectionId: string) => {
    setShowAdminDashboard(false);
    window.setTimeout(() => {
      if (sectionId === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthNotice('');
    try {
      const result = await signInWithGoogleAccount();
      if (result.error) {
        setAuthNotice(result.error);
        handleNavigate('register');
        return;
      }
      if (result.user) {
        if (isVerifiedAdmin(result.user)) {
          setAuthNotice(`Administrator session verified: ${result.user.email}`);
          setShowAdminDashboard(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          setAuthNotice(`Signed in with Google as ${result.user.email ?? 'verified user'}.`);
          handleNavigate('register');
        }
      }
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#141311] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#0E1726] focus:text-white focus:text-xs"
      >
        Skip to main content
      </a>

      <Header
        isSignedIn={Boolean(currentUser)}
        isAdmin={isAdmin}
        adminViewActive={isAdmin && showAdminDashboard}
        onNavigate={handleNavigate}
        onAuthAction={() => void handleGoogleSignIn()}
        onOpenAdmin={() => {
          setShowAdminDashboard(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main id="main-content" className="flex-1">
        {isAdmin && showAdminDashboard && currentUser ? (
          <AdminDashboard
            adminUser={currentUser}
            onOpenPublicSite={() => handleNavigate('top')}
            onOpenCredentialStudio={() => handleNavigate('credentials')}
            onEditionsChanged={setEditions}
          />
        ) : (
          <>
            <HeroSection
              istStatus={istStatus}
              onNavigate={handleNavigate}
              onOpenTutorial={() => setTutorialOpen(true)}
            />
            <TracksSection />
            <HonorsSection />
            <CredentialsStudio
              currentUser={currentUser}
              initialVerifyId={initialVerifyId}
            />
            <RegistrationPortal
              currentUser={currentUser}
              istStatus={istStatus}
              editions={editions}
              authNotice={authNotice}
              authBusy={authBusy}
              onGoogleSignIn={handleGoogleSignIn}
              onOpenAdminDashboard={() => {
                setShowAdminDashboard(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
            <GuidelinesSection />
          </>
        )}
      </main>

      <Footer onNavigate={handleNavigate} />

      <TutorialModal open={tutorialOpen} onClose={() => setTutorialOpen(false)} />
    </div>
  );
}
