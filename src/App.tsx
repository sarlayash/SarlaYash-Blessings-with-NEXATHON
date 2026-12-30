import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { getISTStatus, type ISTStatus } from './data/championship';
import { signInWithGoogleAccount, subscribeToAuth } from './lib/firebase';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { TracksSection } from './components/TracksSection';
import { HonorsSection } from './components/HonorsSection';
import { CredentialsStudio } from './components/CredentialsStudio';
import { RegistrationPortal } from './components/RegistrationPortal';
import { GuidelinesSection } from './components/GuidelinesSection';
import { Footer } from './components/Footer';
import { TutorialModal } from './components/TutorialModal';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authNotice, setAuthNotice] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [istStatus, setIstStatus] = useState<ISTStatus>(() => getISTStatus());
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [initialVerifyId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('verify') ?? '';
  });

  useEffect(() => {
    const unsubscribe = subscribeToAuth(setCurrentUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setIstStatus(getISTStatus());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!initialVerifyId) return;
    const timer = window.setTimeout(() => {
      document.getElementById('credentials')?.scrollIntoView({ behavior: 'smooth' });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [initialVerifyId]);

  const handleNavigate = (sectionId: string) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthNotice('');
    try {
      const result = await signInWithGoogleAccount();
      if (result.error) {
        setAuthNotice(result.error);
      } else if (result.user) {
        setAuthNotice(`Signed in with Google as ${result.user.email ?? 'verified user'}.`);
      }
      handleNavigate('register');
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
        onNavigate={handleNavigate}
        onAuthAction={() => void handleGoogleSignIn()}
      />

      <main id="main-content" className="flex-1">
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
          authNotice={authNotice}
          authBusy={authBusy}
          onGoogleSignIn={handleGoogleSignIn}
        />
        <GuidelinesSection />
      </main>

      <Footer onNavigate={handleNavigate} />

      <TutorialModal open={tutorialOpen} onClose={() => setTutorialOpen(false)} />
    </div>
  );
}
