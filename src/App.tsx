import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CHAMPIONSHIP_CONFIG,
  DEFAULT_EDITIONS,
  getISTStatus,
  type CredentialRecord,
  type EditionRecord,
  type ISTStatus,
} from './data/championship';
import { AccountSessionFactory } from './domain/NexathonOOP';
import {
  fetchEditions,
  fetchParticipantIssuedCredentials,
  sanitizeSerialId,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToAuth,
} from './lib/firebase';
import {
  ADMIN_CHANNEL,
  evaluateLearnerAccount,
  fetchNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
  sendAdHocNotification,
  type InAppNotification,
  type LearnerStanding,
} from './lib/lifecycle';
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
import { BlockedAccountScreen } from './components/BlockedAccountScreen';
import { MobileAppView } from './components/MobileAppView';
import { RoyalCurtain, type CurtainMode } from './components/RoyalCurtain';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [standing, setStanding] = useState<LearnerStanding | null>(null);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [issuedCredentials, setIssuedCredentials] = useState<CredentialRecord[]>([]);
  const [testBusy, setTestBusy] = useState(false);
  const crossedThresholdsRef = useRef<Set<string>>(new Set());

  const [authNotice, setAuthNotice] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [editions, setEditions] = useState<EditionRecord[]>(DEFAULT_EDITIONS);
  const [istStatus, setIstStatus] = useState<ISTStatus>(() => getISTStatus());
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [mobileOverride, setMobileOverride] = useState<'auto' | 'mobile' | 'desktop'>('auto');
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });
  const [initialVerifyId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return sanitizeSerialId(new URLSearchParams(window.location.search).get('verify') ?? '');
  });
  const [curtainMode, setCurtainMode] = useState<CurtainMode>(() => {
    if (typeof window === 'undefined') return null;
    const hasVerify = Boolean(
      sanitizeSerialId(new URLSearchParams(window.location.search).get('verify') ?? '')
    );
    if (hasVerify) return null;
    try {
      if (window.sessionStorage.getItem('nexathon_curtain_seen') === '1') {
        return null;
      }
    } catch {
      // Ignore storage access restrictions in private mode
    }
    return 'welcome';
  });
  const [farewellName, setFarewellName] = useState<string>('');

  // OOP Polymorphic Role Session (GuestSession | ParticipantAccountSession | AdminAccountSession)
  const session = useMemo(
    () => AccountSessionFactory.fromFirebaseUser(currentUser),
    [currentUser]
  );
  const isAdmin = session.canAccessAdminConsole();

  const showMobileApp =
    (mobileOverride === 'mobile' || (mobileOverride === 'auto' && isCompactViewport)) &&
    !showAdminDashboard &&
    !initialVerifyId;

  const refreshAccountLifecycle = useCallback(async (user: User | null) => {
    if (!user) {
      crossedThresholdsRef.current.clear();
      setStanding(null);
      setNotifications([]);
      setIssuedCredentials([]);
      return;
    }
    const activeSession = AccountSessionFactory.fromFirebaseUser(user);
    const admin = activeSession.canAccessAdminConsole();
    // Evaluate first so welcome, reminder (12h/6h/1h), and block alerts exist before inbox fetch
    const evaluated = await evaluateLearnerAccount(user);
    const [inbox, ownedCreds] = await Promise.all([
      fetchNotificationsForUser(user.uid, admin),
      admin
        ? Promise.resolve<CredentialRecord[]>([])
        : fetchParticipantIssuedCredentials(user.uid, user.email ?? ''),
    ]);
    setStanding(evaluated);
    setNotifications(inbox);
    setIssuedCredentials(ownedCreds);
  }, []);

  // Track responsive viewport width for automatic Mobile App Companion mode
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsCompactViewport(e.matches);
    setIsCompactViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Subscribe to Firebase Google Auth — strictly separates Admin vs Participant sessions
  useEffect(() => {
    const unsubscribe = subscribeToAuth((user) => {
      setCurrentUser(user);
      void refreshAccountLifecycle(user);
      const nextSession = AccountSessionFactory.fromFirebaseUser(user);
      if (nextSession.canAccessAdminConsole() && !initialVerifyId) {
        setShowAdminDashboard(true);
      } else if (!user) {
        setShowAdminDashboard(false);
      } else {
        setShowAdminDashboard(false);
      }
    });
    return () => unsubscribe();
  }, [initialVerifyId, refreshAccountLifecycle]);

  useEffect(() => {
    void fetchEditions().then(setEditions);
  }, []);

  // Tick real IST Date & Time clock and unpaid learner 24-hour countdown every second
  useEffect(() => {
    const H12 = 12 * 60 * 60 * 1000;
    const H6 = 6 * 60 * 60 * 1000;
    const H1 = 1 * 60 * 60 * 1000;
    const interval = window.setInterval(() => {
      setIstStatus(getISTStatus());
      setStanding((prev) => {
        if (!prev || prev.statusLabel !== 'unpaid_active') return prev;
        const remainingMs = Math.max(0, prev.paymentDeadlineMs - Date.now());
        if (currentUser) {
          const checkThreshold = (label: string, ms: number) => {
            const key = `${currentUser.uid}_${label}`;
            if (remainingMs > 0 && remainingMs <= ms && !crossedThresholdsRef.current.has(key)) {
              crossedThresholdsRef.current.add(key);
              void refreshAccountLifecycle(currentUser);
            }
          };
          checkThreshold('12h', H12);
          checkThreshold('6h', H6);
          checkThreshold('1h', H1);
        }
        if (remainingMs === 0 && currentUser) {
          const expiredKey = `${currentUser.uid}_expired`;
          if (!crossedThresholdsRef.current.has(expiredKey)) {
            crossedThresholdsRef.current.add(expiredKey);
            void refreshAccountLifecycle(currentUser);
          }
          return { ...prev, remainingMs: 0, blocked: true, statusLabel: 'blocked' };
        }
        return { ...prev, remainingMs };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [currentUser, refreshAccountLifecycle]);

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
    setMobileOverride('desktop');
    window.setTimeout(() => {
      if (sectionId === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthNotice('');
    try {
      const result = await signInWithGoogleAccount();
      if (result.error) {
        setAuthNotice(result.error);
        if (!showMobileApp) handleNavigate('register');
        return;
      }
      if (result.user) {
        await refreshAccountLifecycle(result.user);
        const signedSession = AccountSessionFactory.fromFirebaseUser(result.user);
        if (signedSession.canAccessAdminConsole()) {
          setAuthNotice(`Administrator session verified: ${signedSession.email}`);
          setShowAdminDashboard(true);
          setMobileOverride('desktop');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          setAuthNotice(`Signed in with Google as ${signedSession.email}.`);
          setShowAdminDashboard(false);
          if (!showMobileApp) handleNavigate('register');
        }
      }
    } finally {
      setAuthBusy(false);
    }
  }, [showMobileApp, handleNavigate, refreshAccountLifecycle]);

  const handleMarkRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    void markNotificationRead(id);
  }, []);

  const handleMarkAllRead = useCallback(() => {
    setNotifications((prev) => {
      const unreadIds = prev.filter((n) => !n.read).map((n) => n.id);
      if (unreadIds.length > 0) void markAllNotificationsRead(unreadIds);
      return prev.map((n) => ({ ...n, read: true }));
    });
  }, []);

  const handleSendTestNotification = useCallback(async () => {
    setTestBusy(true);
    try {
      const adminChannel = session.canAccessAdminConsole();
      const timeStr = new Date().toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
      if (!currentUser) {
        setNotifications((prev) => [
          {
            id: `local-${Date.now()}`,
            recipientUid: 'guest-preview',
            recipientEmail: 'guest@preview',
            kind: 'test',
            title: `Preview Notification (${timeStr} IST)`,
            body: 'Sign in with Google to receive live account alerts, 24-hour payment reminders, and official auto-receipts.',
            read: false,
            createdAtMs: Date.now(),
            smsPreview: false,
          },
          ...prev,
        ]);
        return;
      }
      const created = await sendAdHocNotification({
        recipientUid: adminChannel ? ADMIN_CHANNEL : currentUser.uid,
        recipientEmail: adminChannel
          ? CHAMPIONSHIP_CONFIG.adminEmail
          : currentUser.email ?? '',
        kind: 'test',
        title: adminChannel
          ? `Admin Test Alert (${timeStr} IST)`
          : `Participant Test Reminder (${timeStr} IST)`,
        body: adminChannel
          ? `In-app alerts verified for ${CHAMPIONSHIP_CONFIG.adminEmail}. New Google sign-ups, UTR submissions, auto-receipts, and 24-hour auto-blocks deliver here automatically.`
          : `Your in-app notification channel is active. You will receive automatic 12h, 6h, 1h payment reminders and official payment receipts here.`,
        smsPreview: !adminChannel,
      });
      setNotifications((prev) => [created, ...prev]);
    } finally {
      setTestBusy(false);
    }
  }, [session, currentUser]);

  const handleLogOff = useCallback(() => {
    setFarewellName(session.displayName || session.email || '');
    // Synchronously clear all private state so zero prior-user data flashes during farewell
    setCurrentUser(null);
    setStanding(null);
    setNotifications([]);
    setIssuedCredentials([]);
    setShowAdminDashboard(false);
    setAuthNotice('Logged off securely.');
    setCurtainMode('logoff');
    void signOutAccount();
  }, [session]);

  const handleWelcomeComplete = useCallback(() => {
    let shouldAutoPlayIntro = false;
    try {
      window.sessionStorage.setItem('nexathon_curtain_seen', '1');
      if (window.sessionStorage.getItem('nexathon_intro_auto_shown') !== '1') {
        window.sessionStorage.setItem('nexathon_intro_auto_shown', '1');
        shouldAutoPlayIntro = true;
      }
    } catch {
      // Ignore storage access restrictions
    }
    setCurtainMode(null);
    if (shouldAutoPlayIntro && !initialVerifyId && !showAdminDashboard) {
      setTutorialOpen(true);
    }
  }, [initialVerifyId, showAdminDashboard]);

  const handleReEnterStage = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setCurtainMode('welcome');
  }, []);

  const handleSignInFromCurtain = useCallback(() => {
    setCurtainMode(null);
    void handleGoogleSignIn();
  }, [handleGoogleSignIn]);

  const handleCredentialIssued = useCallback((record: CredentialRecord) => {
    setIssuedCredentials((prev) => [record, ...prev.filter((item) => item.id !== record.id)]);
  }, []);

  const handleCloseTutorial = useCallback(() => {
    setTutorialOpen(false);
  }, []);

  const curtainElement = (
    <RoyalCurtain
      mode={curtainMode}
      farewellName={farewellName}
      onWelcomeComplete={handleWelcomeComplete}
      onReEnter={handleReEnterStage}
      onSignInAgain={handleSignInFromCurtain}
    />
  );

  // Permanent Block Gate for unpaid learners past 24 hours
  if (currentUser && standing?.blocked && !isAdmin) {
    return (
      <>
        <BlockedAccountScreen standing={standing} onSignOut={handleLogOff} />
        {curtainElement}
      </>
    );
  }

  // Dedicated Eye-Friendly Mobile App Companion Mode
  if (showMobileApp) {
    return (
      <>
        <MobileAppView
          currentUser={currentUser}
          session={session}
          issuedCredentials={issuedCredentials}
          standing={standing}
          istStatus={istStatus}
          editions={editions}
          notifications={notifications}
          authBusy={authBusy}
          authNotice={authNotice}
          onGoogleSignIn={handleGoogleSignIn}
          onMarkRead={handleMarkRead}
          onMarkAllRead={handleMarkAllRead}
          onSendTestNotification={() => void handleSendTestNotification()}
          onSwitchToDesktop={() => setMobileOverride('desktop')}
          onOpenAdminDashboard={() => {
            setShowAdminDashboard(true);
            setMobileOverride('desktop');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onRefreshStanding={() => void refreshAccountLifecycle(currentUser)}
          onLogOff={handleLogOff}
          testBusy={testBusy}
          isAdmin={isAdmin}
        />
        {curtainElement}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#141311] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#0E1726] focus:text-white focus:text-xs"
      >
        Skip to main content
      </a>

      <Header
        session={session}
        adminViewActive={isAdmin && showAdminDashboard}
        onNavigate={handleNavigate}
        onAuthAction={() => void handleGoogleSignIn()}
        onOpenAdmin={() => {
          setShowAdminDashboard(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onLogOff={handleLogOff}
      />

      <main id="main-content" className="flex-1">
        {isAdmin && showAdminDashboard && currentUser ? (
          <AdminDashboard
            adminUser={currentUser}
            notifications={notifications}
            testBusy={testBusy}
            onMarkRead={handleMarkRead}
            onMarkAllRead={handleMarkAllRead}
            onSendTestNotification={() => void handleSendTestNotification()}
            onNotificationCreated={(notif) =>
              setNotifications((prev) => [notif, ...prev])
            }
            onRefreshNotifications={() => {
              if (currentUser) {
                void fetchNotificationsForUser(currentUser.uid, true).then(setNotifications);
              }
            }}
            onOpenPublicSite={() => handleNavigate('top')}
            onOpenCredentialStudio={() => handleNavigate('credentials')}
            onEditionsChanged={setEditions}
            onLogOff={handleLogOff}
          />
        ) : (
          <>
            <HeroSection
              istStatus={istStatus}
              onNavigate={handleNavigate}
              onOpenTutorial={() => setTutorialOpen(true)}
              onOpenMobileApp={() => {
                setMobileOverride('mobile');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
            <TracksSection />
            <HonorsSection
              session={session}
              issuedCredentials={issuedCredentials}
              istStatus={istStatus}
            />
            <CredentialsStudio
              session={session}
              issuedCredentials={issuedCredentials}
              istStatus={istStatus}
              initialVerifyId={initialVerifyId}
              onCredentialIssued={handleCredentialIssued}
            />
            <RegistrationPortal
              currentUser={currentUser}
              standing={standing}
              notifications={notifications}
              testBusy={testBusy}
              istStatus={istStatus}
              editions={editions}
              authNotice={authNotice}
              authBusy={authBusy}
              onGoogleSignIn={handleGoogleSignIn}
              onOpenAdminDashboard={() => {
                setShowAdminDashboard(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onMarkRead={handleMarkRead}
              onMarkAllRead={handleMarkAllRead}
              onSendTestNotification={() => void handleSendTestNotification()}
              onRefreshStanding={() => void refreshAccountLifecycle(currentUser)}
              onLogOff={handleLogOff}
            />
            <GuidelinesSection />
          </>
        )}
      </main>

      <Footer
        onNavigate={handleNavigate}
        onOpenMobileApp={() => {
          setShowAdminDashboard(false);
          setMobileOverride('mobile');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onReplayCurtain={() => {
          window.scrollTo({ top: 0, behavior: 'auto' });
          setCurtainMode('welcome');
        }}
      />

      <TutorialModal open={tutorialOpen} onClose={handleCloseTutorial} />
      {curtainElement}
    </div>
  );
}
