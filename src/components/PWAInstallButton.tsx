import { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

interface PWAInstallButtonProps {
  compact?: boolean;
  darkSurface?: boolean;
}

export function PWAInstallButton({ compact = false, darkSurface = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const btnClasses = darkSurface
    ? 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#E8CE82] text-[#0E1726] rounded-lg cursor-pointer whitespace-nowrap'
    : 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF6EE] rounded-lg cursor-pointer whitespace-nowrap';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={btnClasses}>
        <Download className="w-4 h-4 shrink-0" />
        {compact ? 'Install App' : 'Install NEXATHON App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={btnClasses}>
          <Smartphone className="w-4 h-4 shrink-0" />
          {compact ? 'Add to Home' : 'Install on iPhone / iPad'}
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-[#0E1726]/75 flex items-center justify-center p-4"
          >
            <div className="bg-[#FAF6EE] text-[#1F2937] border border-[#DED5C5] rounded-2xl w-full max-w-sm p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-2xl font-semibold text-[#0E1726]">
                  Add to Home Screen
                </h3>
                <button
                  type="button"
                  aria-label="Close guide"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-10 h-10 inline-flex items-center justify-center rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm leading-relaxed space-y-2 list-decimal list-inside">
                <li>
                  Tap the <strong>Share</strong> icon in Safari’s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> to launch NEXATHON full-screen.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] text-sm font-semibold bg-[#0E1726] text-white rounded-lg cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
