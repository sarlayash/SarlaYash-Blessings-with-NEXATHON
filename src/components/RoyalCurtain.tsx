import { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, LogIn, Sparkles } from 'lucide-react';
import { CHAMPIONSHIP_CONFIG } from '../data/championship';

export type CurtainMode = 'welcome' | 'logoff' | null;

interface RoyalCurtainProps {
  mode: CurtainMode;
  farewellName?: string;
  onWelcomeComplete: () => void;
  onReEnter: () => void;
  onSignInAgain: () => void;
}

const WELCOME_TOTAL_MS = 15000;
const WELCOME_HOLD_MS = 2200;
const SKIP_DURATION_MS = 520;
const LOGOFF_DROP_MS = 1900;

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  speed: number;
  kind: 'ambient' | 'hem';
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export function RoyalCurtain({
  mode,
  farewellName,
  onWelcomeComplete,
  onReEnter,
  onSignInAgain,
}: RoyalCurtainProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(15);
  const [logoffSettled, setLogoffSettled] = useState(false);
  const [skipping, setSkipping] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const liftRef = useRef<number>(mode === 'logoff' ? 1 : 0);
  const startTimeRef = useRef<number>(0);
  const skipStartRef = useRef<number | null>(null);
  const skipFromRef = useRef<number>(0);
  const doneRef = useRef<boolean>(false);

  const applyLiftToDom = (lift: number) => {
    if (curtainRef.current) {
      curtainRef.current.style.transform = `translate3d(0, ${-lift * 100}%, 0)`;
    }
    if (progressBarRef.current) {
      progressBarRef.current.style.width = `${Math.min(100, Math.max(0, lift * 100))}%`;
    }
  };

  const triggerSkip = useCallback(() => {
    if (mode !== 'welcome' || skipping || doneRef.current) return;
    setSkipping(true);
    skipFromRef.current = liftRef.current;
    skipStartRef.current = performance.now();
  }, [mode, skipping]);

  // Allow Escape key to skip the 15-second welcome curtain
  useEffect(() => {
    if (mode !== 'welcome') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        triggerSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, triggerSkip]);

  // Main 60fps animation & golden shimmer particle loop
  useEffect(() => {
    if (!mode) return;

    doneRef.current = false;
    skipStartRef.current = null;
    setSkipping(false);
    setLogoffSettled(false);
    setSecondsLeft(15);

    const initialLift = mode === 'welcome' ? 0 : 1;
    liftRef.current = initialLift;
    applyLiftToDom(initialLift);
    startTimeRef.current = performance.now();

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      if (!canvas || !ctx) return;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Seed ambient golden dust particles
    const particleCount = Math.min(95, Math.max(48, Math.floor(width / 16)));
    const particles: SparkleParticle[] = Array.from({ length: particleCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.28,
      vy: -(Math.random() * 0.35 + 0.08),
      size: Math.random() * 2.2 + 0.8,
      alpha: Math.random() * 0.65 + 0.25,
      phase: Math.random() * Math.PI * 2,
      speed: Math.random() * 0.03 + 0.015,
      kind: 'ambient',
    }));

    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startTimeRef.current;

      if (mode === 'welcome') {
        if (skipStartRef.current !== null) {
          const skipProgress = Math.min(1, (now - skipStartRef.current) / SKIP_DURATION_MS);
          const eased = easeOutQuart(skipProgress);
          const nextLift = skipFromRef.current + (1 - skipFromRef.current) * eased;
          liftRef.current = nextLift;
          applyLiftToDom(nextLift);
          setSecondsLeft(0);
          if (skipProgress >= 1 && !doneRef.current) {
            doneRef.current = true;
            onWelcomeComplete();
            return;
          }
        } else {
          const remaining = Math.max(0, Math.ceil((WELCOME_TOTAL_MS - elapsed) / 1000));
          setSecondsLeft((prev) => (prev === remaining ? prev : remaining));

          if (elapsed <= WELCOME_HOLD_MS) {
            liftRef.current = 0;
          } else {
            const liftProgress = Math.min(
              1,
              (elapsed - WELCOME_HOLD_MS) / (WELCOME_TOTAL_MS - WELCOME_HOLD_MS)
            );
            liftRef.current = easeInOutCubic(liftProgress);
          }
          applyLiftToDom(liftRef.current);

          if (elapsed >= WELCOME_TOTAL_MS && !doneRef.current) {
            doneRef.current = true;
            onWelcomeComplete();
            return;
          }
        }
      } else if (mode === 'logoff') {
        const dropProgress = Math.min(1, elapsed / LOGOFF_DROP_MS);
        const nextLift = 1 - easeInOutCubic(dropProgress);
        liftRef.current = nextLift;
        applyLiftToDom(nextLift);
        if (dropProgress >= 1 && !doneRef.current) {
          doneRef.current = true;
          setLogoffSettled(true);
        }
      }

      // Draw golden shimmer canvas
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        const hemY = height * (1 - liftRef.current);

        // Emit subtle golden sparkles right along the moving bottom hem
        if (hemY > 6 && hemY < height + 10) {
          const isMoving =
            (mode === 'welcome' && elapsed > WELCOME_HOLD_MS) ||
            (mode === 'logoff' && !doneRef.current);
          const emitCount = isMoving ? 4 : 1;
          for (let i = 0; i < emitCount; i++) {
            if (particles.length < 180) {
              particles.push({
                x: Math.random() * width,
                y: hemY + (Math.random() - 0.5) * 14,
                vx: (Math.random() - 0.5) * 0.75,
                vy: Math.random() * 1.1 + 0.25,
                size: Math.random() * 2.5 + 0.9,
                alpha: 0.95,
                phase: Math.random() * Math.PI * 2,
                speed: 0.06,
                kind: 'hem',
              });
            }
          }
        }

        // Update and paint particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.phase += p.speed;

          if (p.kind === 'hem') {
            p.alpha -= 0.018;
            if (p.alpha <= 0 || p.y > height + 20) {
              particles.splice(i, 1);
              continue;
            }
          } else {
            // Wrap ambient dust smoothly inside the velvet curtain face
            if (p.y < -10) p.y = hemY > 20 ? hemY - 5 : height + 5;
            if (p.x < -10) p.x = width + 5;
            if (p.x > width + 10) p.x = -5;
            // Only show ambient dust on the covered curtain area
            if (p.y > hemY) continue;
          }

          const twinkle = 0.55 + 0.45 * Math.sin(p.phase);
          const finalAlpha = Math.max(0, Math.min(1, p.alpha * twinkle));

          ctx.save();
          ctx.globalAlpha = finalAlpha;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2.6);
          grad.addColorStop(0, '#FFF5CC');
          grad.addColorStop(0.35, '#E8CE82');
          grad.addColorStop(1, 'rgba(201, 162, 75, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [mode, onWelcomeComplete]);

  if (!mode) return null;

  const isWelcome = mode === 'welcome';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isWelcome ? 'SarlaYash Royal Welcome Curtain' : 'SarlaYash Royal Farewell Curtain'}
      className="fixed inset-0 z-[100] overflow-hidden select-none pointer-events-auto"
    >
      {/* Rising / Descending Dark Navy-Black Velvet Stage Curtain */}
      <div
        ref={curtainRef}
        className="royal-curtain-velvet absolute inset-0 w-full h-full flex flex-col items-center justify-center px-6 will-change-transform"
        style={{
          transform: isWelcome ? 'translate3d(0, 0%, 0)' : 'translate3d(0, -100%, 0)',
        }}
      >
        {/* Soft theatrical warm spotlight behind crest */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 60% 48% at 50% 46%, rgba(232, 206, 130, 0.16) 0%, rgba(201, 162, 75, 0.05) 38%, rgba(3, 6, 14, 0) 72%)',
          }}
        />

        {/* Animated subtle golden sweep */}
        <div aria-hidden="true" className="royal-curtain-sheen pointer-events-none absolute inset-0" />

        {/* Central Royal Typography & Seal */}
        <div className="relative z-10 max-w-2xl w-full text-center flex flex-col items-center gap-5 sm:gap-6">
          {/* Official Gold Seal */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-3 rounded-full border border-[#E8CE82]/35"
            />
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 border-[#E8CE82] shadow-[0_0_40px_rgba(232,206,130,0.32)] bg-[#060C18]">
              <img
                src={CHAMPIONSHIP_CONFIG.assets.goldSeal}
                alt="SarlaYash NEXATHON official gold seal"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-mono tracking-[0.26em] text-[#E8CE82] uppercase">
              <Sparkles className="w-3.5 h-3.5 text-[#E8CE82]" />
              SarlaYash Blessings
              <Sparkles className="w-3.5 h-3.5 text-[#E8CE82]" />
            </p>

            <h2 className="font-serif text-4xl sm:text-6xl font-semibold text-[#FFF8E6] tracking-[0.02em] leading-[1.05] drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]">
              {isWelcome ? 'Royal Welcome' : 'Royal Farewell'}
            </h2>

            <div className="flex items-center justify-center gap-3 py-1">
              <span className="h-px w-12 sm:w-20 bg-gradient-to-r from-transparent to-[#E8CE82]/80" />
              <span className="text-xs font-serif italic text-[#E8CE82] tracking-wider">
                NEXATHON · Powered By Kapil
              </span>
              <span className="h-px w-12 sm:w-20 bg-gradient-to-l from-transparent to-[#E8CE82]/80" />
            </div>

            {isWelcome ? (
              <p className="text-sm sm:text-base text-[#D7DFEC] max-w-md mx-auto leading-relaxed">
                Unveiling India’s prestigious{' '}
                <span className="text-[#F2DD9B] font-semibold">
                  {CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} / month
                </span>{' '}
                championship of merit, discipline &amp; precision.
              </p>
            ) : (
              <div className="space-y-2 max-w-md mx-auto">
                <p className="text-sm sm:text-base text-[#E6ECF5] leading-relaxed">
                  {farewellName
                    ? `You have been logged off gracefully, ${farewellName}.`
                    : 'Your session has been logged off gracefully.'}
                </p>
                <p className="text-xs sm:text-sm text-[#B7C2D4] leading-relaxed">
                  Thank you for gracing SarlaYash Blessings with NEXATHON. May excellence
                  guide your journey until you return.
                </p>
              </div>
            )}
          </div>

          {/* Log Off Actions (shown cleanly once curtain settles down) */}
          {!isWelcome && logoffSettled && (
            <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onReEnter}
                className="min-h-[46px] px-6 py-2.5 text-sm font-semibold bg-[#E8CE82] text-[#080F1E] hover:bg-[#F5E3A8] transition-colors rounded-sm cursor-pointer shadow-[0_6px_24px_rgba(232,206,130,0.22)]"
              >
                Unveil Stage Again
              </button>
              <button
                type="button"
                onClick={onSignInAgain}
                className="min-h-[46px] px-6 py-2.5 text-sm font-semibold border border-[#E8CE82]/60 text-[#FFF8E6] hover:bg-white/10 transition-colors rounded-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-[#E8CE82]" />
                Sign In with Google
              </button>
            </div>
          )}
        </div>

        {/* Burnished Gold Stage Hem Trim at Bottom of Velvet Curtain */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-5 pointer-events-none"
        >
          <div className="h-[3px] w-full bg-gradient-to-r from-[#6E5015] via-[#FFF0B8] to-[#6E5015]" />
          <div className="h-4 w-full royal-curtain-fringe" />
          <div className="absolute inset-x-0 -bottom-6 h-8 bg-gradient-to-b from-[#E8CE82]/35 to-transparent" />
        </div>
      </div>

      {/* Live 60fps Golden Shimmer Dust Overlay */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[101]"
      />

      {/* Fixed Skip Control & Countdown Bar during 15s Welcome Unveiling */}
      {isWelcome && (
        <div className="fixed bottom-5 right-5 left-5 sm:left-auto z-[102] flex items-center justify-between sm:justify-end gap-3 pb-safe">
          <div className="flex items-center gap-2.5 px-3.5 py-2 bg-[#060C18]/85 border border-[#E8CE82]/35 backdrop-blur-md rounded-sm">
            <div className="w-16 h-1 bg-white/15 overflow-hidden rounded-full">
              <div
                ref={progressBarRef}
                className="h-full bg-gradient-to-r from-[#C9A24B] to-[#FFF0B8]"
                style={{ width: '0%' }}
              />
            </div>
            <span className="font-mono text-[11px] text-[#E8CE82] tabular-nums whitespace-nowrap">
              {secondsLeft}s
            </span>
          </div>

          <button
            type="button"
            onClick={triggerSkip}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold tracking-wide bg-[#E8CE82] text-[#080F1E] hover:bg-[#FFF0B8] transition-colors rounded-sm cursor-pointer shadow-lg whitespace-nowrap"
          >
            Skip
            <FastForward className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
