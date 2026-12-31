import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CHAMPIONSHIP_CONFIG, TUTORIAL_SLIDES } from '../data/championship';
import {
  INTRO_LANGUAGES,
  buildIntroTimeline,
  downloadIntroScriptTxt,
  downloadIntroSrt,
  downloadIntroVideoFile,
  formatMmSs,
  type IntroLanguage,
} from '../lib/introVideo';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

const LANG_ORDER: IntroLanguage[] = ['en', 'hi', 'hinglish'];

export const TutorialModal = memo(function TutorialModal({ open, onClose }: TutorialModalProps) {
  const [lang, setLang] = useState<IntroLanguage>('en');
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [needsUnmuteTap, setNeedsUnmuteTap] = useState(false);
  const [videoError, setVideoError] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(INTRO_LANGUAGES.en.realTotalSec);
  const [downloadingLang, setDownloadingLang] = useState<IntroLanguage | null>(null);
  const [videoNotice, setVideoNotice] = useState('');
  const [lastDirectUrl, setLastDirectUrl] = useState('');
  const [lastFilename, setLastFilename] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const timelines = useMemo(
    () => ({
      en: buildIntroTimeline(TUTORIAL_SLIDES, 'en'),
      hi: buildIntroTimeline(TUTORIAL_SLIDES, 'hi'),
      hinglish: buildIntroTimeline(TUTORIAL_SLIDES, 'hinglish'),
    }),
    []
  );

  const activeTimeline = timelines[lang];
  const activeMeta = INTRO_LANGUAGES[lang];

  const activeSlideIdx = useMemo(() => {
    const idx = activeTimeline.entries.findIndex(
      (entry) => currentTime >= entry.startSec && currentTime < entry.endSec
    );
    return idx >= 0 ? idx : activeTimeline.entries.length - 1;
  }, [activeTimeline, currentTime]);

  const activeEntry = activeTimeline.entries[activeSlideIdx];

  const attemptAutoPlay = useCallback(async (video: HTMLVideoElement) => {
    setNeedsUnmuteTap(false);
    setVideoError('');
    // First try unmuted autoplay with full studio voice
    try {
      video.muted = false;
      setMuted(false);
      await video.play();
      setPlaying(true);
      return;
    } catch {
      // Browser blocked unmuted autoplay prior to user gesture — auto-play muted immediately
      // and show a crisp one-tap "Tap to Unmute Voice" button.
    }
    try {
      video.muted = true;
      setMuted(true);
      setNeedsUnmuteTap(true);
      await video.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  }, []);

  const handleClose = useCallback(() => {
    const video = videoRef.current;
    if (video) video.pause();
    setPlaying(false);
    onCloseRef.current();
  }, []);

  // Separate Escape-key listener so it never interferes with video playback
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose]);

  // Reset & auto-play ONLY when modal opens or language changes
  useEffect(() => {
    if (!open) {
      const video = videoRef.current;
      if (video) video.pause();
      setPlaying(false);
      return;
    }

    const meta = INTRO_LANGUAGES[lang];
    setVideoNotice('');
    setVideoError('');
    setCurrentTime(0);
    setDuration(meta.realTotalSec);

    const raf = window.requestAnimationFrame(() => {
      const video = videoRef.current;
      if (video) {
        if (video.currentTime > 0.25) {
          try {
            video.currentTime = 0;
          } catch {
            // Video metadata may still be loading
          }
        }
        void attemptAutoPlay(video);
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [open, lang, attemptAutoPlay]);

  const handleTogglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      if (needsUnmuteTap) {
        video.muted = false;
        setMuted(false);
        setNeedsUnmuteTap(false);
      }
      try {
        await video.play();
        setPlaying(true);
        setVideoError('');
      } catch {
        setPlaying(false);
      }
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  const handleUnmuteTap = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    setMuted(false);
    setNeedsUnmuteTap(false);
    if (video.paused) {
      void video.play().catch(() => {});
    }
  };

  const handleToggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted) setNeedsUnmuteTap(false);
  };

  const handleReplay = () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    video.muted = false;
    setMuted(false);
    setNeedsUnmuteTap(false);
    void video.play().then(() => setPlaying(true)).catch(() => {});
  };

  const handleJumpToScene = (startSec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = startSec;
    setCurrentTime(startSec);
    if (video.paused) {
      void video.play().then(() => setPlaying(true)).catch(() => {});
    }
  };

  const handleDownloadVideo = async (targetLang: IntroLanguage) => {
    if (downloadingLang !== null) return;
    setDownloadingLang(targetLang);
    setVideoNotice('');
    setLastDirectUrl(INTRO_LANGUAGES[targetLang].videoUrl);
    setLastFilename(INTRO_LANGUAGES[targetLang].videoFilename);
    try {
      const result = await downloadIntroVideoFile(targetLang);
      if (result.error) {
        setVideoNotice(result.error);
      } else if (result.filename) {
        setVideoNotice(
          result.usedFallback
            ? `Started direct download of ${result.filename} (${result.sizeMb ?? INTRO_LANGUAGES[targetLang].videoSizeMb} MB). If your browser opened a preview instead, use the direct save link below.`
            : `Downloaded ${result.filename} (${result.sizeMb ?? INTRO_LANGUAGES[targetLang].videoSizeMb} MB, HD MP4 with full ${INTRO_LANGUAGES[targetLang].label} voice-over baked inside).`
        );
      }
    } finally {
      setDownloadingLang(null);
    }
  };

  if (!open) return null;

  const progressPct = Math.min(100, (currentTime / Math.max(1, duration)) * 100);

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#0E1726]/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
    >
      <div className="bg-[#FAF8F4] border border-[#D8CEBE] w-full max-w-3xl overflow-hidden shadow-2xl my-auto">
        {/* Top Navy Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#0E1726] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
              alt="SarlaYash emblem"
              className="w-9 h-9 rounded-full border border-[#E8CE82]/60 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-mono text-[#E8CE82] truncate">
                INTRO VIDEO · STEP {activeEntry.slide.step} · {activeMeta.label.toUpperCase()} ({formatMmSs(duration)})
              </p>
              <h3
                id="guided-tour-title"
                className="font-serif text-xl sm:text-2xl font-semibold truncate"
              >
                {activeEntry.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close intro video"
            className="w-9 h-9 inline-flex items-center justify-center text-[#E5DFD5] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 16:9 Real HD MP4 Player with Studio Human Voice-Over & Native Controls */}
        <div className="aspect-[16/9] bg-[#070D19] relative overflow-hidden">
          <video
            ref={videoRef}
            key={activeMeta.videoUrl}
            src={activeMeta.videoUrl}
            autoPlay
            controls
            playsInline
            preload="auto"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onVolumeChange={(e) => {
              const v = e.currentTarget;
              setMuted(v.muted || v.volume === 0);
              if (!v.muted && v.volume > 0) setNeedsUnmuteTap(false);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onError={() => {
              setPlaying(false);
              setVideoError(
                `Could not stream ${activeMeta.videoFilename} here. Use the download button or direct save link below.`
              );
            }}
            className="w-full h-full object-contain bg-[#070D19]"
          />

          {needsUnmuteTap && !videoError && (
            <button
              type="button"
              onClick={handleUnmuteTap}
              className="absolute top-3 right-3 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#E8CE82] text-[#080F1E] hover:bg-[#FFF0B8] rounded-sm shadow-lg cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              Tap to Unmute Voice
            </button>
          )}

          {videoError && (
            <div className="absolute inset-0 bg-[#070D19]/92 flex flex-col items-center justify-center p-6 text-center gap-3">
              <p className="text-sm text-[#FAF8F4] max-w-md">{videoError}</p>
              <a
                href={activeMeta.videoUrl}
                download={activeMeta.videoFilename}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#E8CE82] text-[#080F1E] rounded-sm"
              >
                <Download className="w-4 h-4" />
                Save {activeMeta.videoFilename}
              </a>
            </div>
          )}
        </div>

        {/* Overall Video Progress Bar */}
        <div
          className="bg-[#E5DFD5] h-1.5 w-full relative cursor-pointer"
          role="progressbar"
          aria-valuenow={Math.round(progressPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            handleJumpToScene(pct * duration);
          }}
        >
          <div
            className="h-full bg-[#9A6F26] transition-[width] duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Controls, Chapters & Direct Downloads */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Row 1: Language Selector + Mute Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap p-0.5 bg-[#EAE4D9] rounded-sm gap-0.5">
              {LANG_ORDER.map((code) => {
                const meta = INTRO_LANGUAGES[code];
                const isSelected = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#0E1726] text-[#E8CE82]'
                        : 'text-[#5E5850] hover:text-[#0E1726]'
                    }`}
                  >
                    {meta.label}{' '}
                    <span className="font-mono text-[10px] opacity-85">
                      {formatMmSs(meta.realTotalSec)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-[#5E5850] tabular-nums">
                {formatMmSs(currentTime)} / {formatMmSs(duration)}
              </span>
              <button
                type="button"
                aria-label={muted ? 'Unmute voice' : 'Mute voice'}
                onClick={handleToggleMute}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0E1726] border border-[#D8CEBE] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#8B261D]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#1E5631]" />
                )}
                {muted ? 'Muted' : 'Voice On'}
              </button>
            </div>
          </div>

          {/* Row 2: Playback & Chapter Jump Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTogglePlay()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] rounded-sm cursor-pointer"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#D8CEBE] text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {activeTimeline.entries.map((entry, idx) => (
                <button
                  key={entry.slide.step}
                  type="button"
                  title={entry.title}
                  onClick={() => handleJumpToScene(entry.startSec)}
                  className={`px-2 py-1 text-[11px] font-mono rounded-sm cursor-pointer border transition-colors ${
                    idx === activeSlideIdx
                      ? 'bg-[#0E1726] text-[#E8CE82] border-[#0E1726]'
                      : 'bg-[#FFFFFF] text-[#5E5850] border-[#D8CEBE] hover:text-[#0E1726]'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Row 3: Instant HD MP4 Downloads (Full Voice Baked In!) + Captions & Script */}
          <div className="border-t border-[#E5DFD5] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E1726]">
                <Download className="w-3.5 h-3.5 text-[#8A611C]" />
                Instant HD MP4 Download with Real Voice-Over
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadIntroSrt(activeTimeline)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[#D8CEBE] text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
                >
                  <Subtitles className="w-3 h-3" />
                  {activeMeta.shortLabel} .SRT
                </button>
                <button
                  type="button"
                  onClick={() => downloadIntroScriptTxt(activeTimeline)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[#D8CEBE] text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  {activeMeta.shortLabel} Script
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {LANG_ORDER.map((code) => {
                const meta = INTRO_LANGUAGES[code];
                const isBusy = downloadingLang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    disabled={downloadingLang !== null}
                    onClick={() => void handleDownloadVideo(code)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#0E1726]/25 bg-[#FFFFFF] text-[#0E1726] hover:bg-[#0E1726] hover:text-[#E8CE82] transition-colors rounded-sm cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Film className="w-3.5 h-3.5" />
                    )}
                    {meta.label} MP4 ({formatMmSs(meta.realTotalSec)})
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] leading-relaxed text-[#5E5850]">
              Each HD MP4 includes clear spoken voice-over (English, हिन्दी, or Hinglish) with
              synced subtitles and zero noise. You can also use the player&apos;s own menu or{' '}
              <a
                href={activeMeta.videoUrl}
                download={activeMeta.videoFilename}
                className="underline font-medium text-[#1E3A5F] hover:text-[#0E1726]"
              >
                direct save link ({activeMeta.videoFilename})
              </a>
              .
            </p>

            {videoNotice && (
              <div className="text-xs leading-relaxed text-[#1E3A5F] bg-[#FFFFFF] border border-[#D8CEBE] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <span>{videoNotice}</span>
                {lastDirectUrl && (
                  <a
                    href={lastDirectUrl}
                    download={lastFilename}
                    className="inline-flex items-center gap-1 font-semibold text-[#8A611C] hover:underline whitespace-nowrap"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Direct Save
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
