import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Film,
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
  formatMmSs,
  pickBestVoice,
  prepareSpeechText,
  renderAndDownloadIntroVideo,
  splitNarrationChunks,
  type IntroLanguage,
} from '../lib/introVideo';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

const LANG_ORDER: IntroLanguage[] = ['en', 'hi', 'hinglish'];

export function TutorialModal({ open, onClose }: TutorialModalProps) {
  const [index, setIndex] = useState(0);
  const [lang, setLang] = useState<IntroLanguage>('en');
  const [playing, setPlaying] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(true);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const [slideElapsedMs, setSlideElapsedMs] = useState(0);
  const [speechActive, setSpeechActive] = useState(false);
  const [videoNotice, setVideoNotice] = useState('');

  // Video export / render state
  const [exportLang, setExportLang] = useState<IntroLanguage | null>(null);
  const [exportProgress, setExportProgress] = useState<{
    percent: number;
    elapsedSec: number;
    totalSec: number;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Refs for clean async voice-over sequencing (eliminates stale closures & choppy cuts)
  const runTokenRef = useRef(0);
  const startTimerRef = useRef<number | null>(null);
  const nextChunkTimerRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const keepAliveRef = useRef<number | null>(null);
  const slideDoneBySpeechRef = useRef(false);

  const timelines = useMemo(
    () => ({
      en: buildIntroTimeline(TUTORIAL_SLIDES, 'en'),
      hi: buildIntroTimeline(TUTORIAL_SLIDES, 'hi'),
      hinglish: buildIntroTimeline(TUTORIAL_SLIDES, 'hinglish'),
    }),
    []
  );

  const activeTimeline = timelines[lang];
  const activeEntry = activeTimeline.entries[index];
  const activeMeta = INTRO_LANGUAGES[lang];

  const stopAllTimersAndSpeech = useCallback(() => {
    runTokenRef.current += 1;
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    if (nextChunkTimerRef.current !== null) {
      window.clearTimeout(nextChunkTimerRef.current);
      nextChunkTimerRef.current = null;
    }
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (keepAliveRef.current !== null) {
      window.clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeechActive(false);
  }, []);

  const handleClose = useCallback(() => {
    stopAllTimersAndSpeech();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setPlaying(false);
    setExportLang(null);
    setExportProgress(null);
    onClose();
  }, [onClose, stopAllTimersAndSpeech]);

  // Load natural system voices safely (avoids robotic fallback voices)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      try {
        const list = window.speechSynthesis.getVoices();
        if (list.length > 0) voicesRef.current = list;
      } catch {
        // ignore
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  // Reset cleanly on open/close & support Escape key
  useEffect(() => {
    if (!open) {
      stopAllTimersAndSpeech();
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      setPlaying(false);
      setSlideElapsedMs(0);
      setExportLang(null);
      setExportProgress(null);
      return;
    }

    setVideoNotice('');
    setSlideElapsedMs(0);
    setPlaying(true);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      stopAllTimersAndSpeech();
    };
  }, [open, handleClose, stopAllTimersAndSpeech]);

  // Smooth elapsed progress ticker synced to the active language's slide duration
  useEffect(() => {
    if (!open || !playing) return;
    setSlideElapsedMs(0);
    const startTs = performance.now();
    const tick = window.setInterval(() => {
      const elapsed = Math.min(activeEntry.durationMs, performance.now() - startTs);
      setSlideElapsedMs(elapsed);
    }, 100);
    return () => window.clearInterval(tick);
  }, [open, playing, index, lang, activeEntry.durationMs]);

  // Chunked, voice-synced narration + auto-advance (never cuts off speech mid-sentence)
  useEffect(() => {
    stopAllTimersAndSpeech();
    slideDoneBySpeechRef.current = false;

    if (!open || !playing) return;

    const myToken = runTokenRef.current;

    const advanceToNextSlide = () => {
      if (runTokenRef.current !== myToken) return;
      if (index < TUTORIAL_SLIDES.length - 1) {
        setIndex((prev) => Math.min(TUTORIAL_SLIDES.length - 1, prev + 1));
      } else {
        setPlaying(false);
        setSlideElapsedMs(activeEntry.durationMs);
      }
    };

    const scheduleTimerFallback = (waitMs: number) => {
      if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = window.setTimeout(() => {
        if (runTokenRef.current !== myToken) return;
        advanceToNextSlide();
      }, waitMs);
    };

    const canSpeak =
      speakEnabled &&
      exportLang === null &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window;

    if (!canSpeak) {
      scheduleTimerFallback(activeEntry.durationMs);
      return () => {
        stopAllTimersAndSpeech();
      };
    }

    // Prepare smooth natural spoken text split into short chunks
    const titleSpoken = prepareSpeechText(activeEntry.title, lang);
    const bodySpoken = prepareSpeechText(activeEntry.body, lang);
    const chunks = [titleSpoken, ...splitNarrationChunks(bodySpoken, 130)].filter(Boolean);
    const chosenVoice = pickBestVoice(voicesRef.current, lang);

    // Safety ceiling if a browser freezes speechSynthesis without firing onend
    scheduleTimerFallback(activeEntry.durationMs + 4500);

    // Keep Chrome speechSynthesis alive during longer Hindi/English lines
    keepAliveRef.current = window.setInterval(() => {
      if (runTokenRef.current !== myToken) return;
      try {
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      } catch {
        // ignore
      }
    }, 9000);

    let chunkIdx = 0;

    const speakNextChunk = () => {
      if (runTokenRef.current !== myToken) return;
      if (chunkIdx >= chunks.length) {
        setSpeechActive(false);
        slideDoneBySpeechRef.current = true;
        // Wait a calm breathing pause after voice-over finishes before next slide
        scheduleTimerFallback(850);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[chunkIdx]);
      utterance.lang = chosenVoice?.lang || activeMeta.speechLang;
      if (chosenVoice) utterance.voice = chosenVoice;
      utterance.rate = activeMeta.speechRate;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;

      utterance.onstart = () => {
        if (runTokenRef.current === myToken) setSpeechActive(true);
      };

      utterance.onend = () => {
        if (runTokenRef.current !== myToken) return;
        chunkIdx += 1;
        // Small natural pause between sentences so speech sounds fluid, not rushed
        nextChunkTimerRef.current = window.setTimeout(speakNextChunk, 180);
      };

      utterance.onerror = () => {
        if (runTokenRef.current !== myToken) return;
        setSpeechActive(false);
        // Fall back smoothly to exact language-matched duration timer
        scheduleTimerFallback(Math.max(1800, activeEntry.durationMs - slideElapsedMs));
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeechActive(false);
        scheduleTimerFallback(activeEntry.durationMs);
      }
    };

    // Short delay after cancel() fixes clipped first syllables in Chrome/Edge/Safari
    startTimerRef.current = window.setTimeout(speakNextChunk, 110);

    return () => {
      stopAllTimersAndSpeech();
    };
    // Intentionally exclude slideElapsedMs from deps so ticker does not restart narration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    playing,
    speakEnabled,
    exportLang,
    index,
    lang,
    activeEntry.title,
    activeEntry.body,
    activeEntry.durationMs,
    activeMeta.speechLang,
    activeMeta.speechRate,
    stopAllTimersAndSpeech,
  ]);

  const handleLanguageChange = (nextLang: IntroLanguage) => {
    stopAllTimersAndSpeech();
    setLang(nextLang);
    setSlideElapsedMs(0);
    setVideoNotice('');
  };

  const handleTogglePlay = () => {
    if (!playing && index === TUTORIAL_SLIDES.length - 1 && slideElapsedMs >= activeEntry.durationMs - 150) {
      setIndex(0);
      setSlideElapsedMs(0);
    }
    setPlaying((prev) => !prev);
  };

  const handleReplay = () => {
    stopAllTimersAndSpeech();
    setIndex(0);
    setSlideElapsedMs(0);
    setPlaying(true);
  };

  const handleExportVideo = async (targetLang: IntroLanguage) => {
    if (exportLang !== null) return;
    stopAllTimersAndSpeech();
    setPlaying(false);
    setVideoNotice('');

    const targetTimeline = timelines[targetLang];
    const controller = new AbortController();
    abortRef.current = controller;
    setExportLang(targetLang);
    setExportProgress({
      percent: 0,
      elapsedSec: 0,
      totalSec: targetTimeline.totalSec,
    });

    try {
      const result = await renderAndDownloadIntroVideo({
        timeline: targetTimeline,
        signal: controller.signal,
        onProgress: (info) => setExportProgress(info),
      });

      if (result.cancelled) {
        setVideoNotice(`${INTRO_LANGUAGES[targetLang].label} video export cancelled.`);
      } else if (result.error) {
        setVideoNotice(result.error);
      } else if (result.filename) {
        setVideoNotice(
          `Downloaded ${result.filename} (${formatMmSs(targetTimeline.totalSec)}, synced to ${INTRO_LANGUAGES[targetLang].label} narration timing with subtitles & ambient music).`
        );
      }
    } finally {
      abortRef.current = null;
      setExportLang(null);
      setExportProgress(null);
    }
  };

  const handleCancelExport = () => {
    abortRef.current?.abort();
  };

  if (!open) return null;

  const overallElapsedSec =
    activeEntry.startSec + Math.min(activeEntry.durationSec, slideElapsedMs / 1000);
  const overallProgressPct = Math.min(
    100,
    (overallElapsedSec / Math.max(1, activeTimeline.totalSec)) * 100
  );
  const activeSlidePct = Math.min(
    100,
    (slideElapsedMs / Math.max(1, activeEntry.durationMs)) * 100
  );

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
                INTRO VIDEO · STEP {activeEntry.slide.step} · {activeMeta.label.toUpperCase()} ({formatMmSs(activeTimeline.totalSec)})
              </p>
              <h3 id="guided-tour-title" className="font-serif text-xl sm:text-2xl font-semibold truncate">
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

        {/* 16:9 Stage Viewport with Live Subtitles & Timing */}
        <div className="aspect-[16/9] bg-[#070D19] relative overflow-hidden">
          <img
            src={activeEntry.slide.image}
            alt={activeEntry.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-55 transition-all duration-700"
            style={{
              transform: playing ? `scale(${1.02 + (activeSlidePct / 100) * 0.06})` : 'scale(1.02)',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#070D19]/95 via-[#070D19]/35 to-[#070D19]/55"
          />

          {/* Top timing badge */}
          <div className="absolute top-3 left-4 right-4 flex items-center justify-between gap-2 text-[11px] font-mono text-[#E8CE82]">
            <span>
              {speechActive ? '● Narrating smoothly…' : playing ? 'Playing' : 'Paused'}
            </span>
            <span className="tabular-nums bg-[#060C18]/75 px-2.5 py-1 border border-[#E8CE82]/30">
              {formatMmSs(overallElapsedSec)} / {formatMmSs(activeTimeline.totalSec)}
            </span>
          </div>

          {/* Subtitle overlay */}
          <div className="absolute inset-x-4 sm:inset-x-6 bottom-4 sm:bottom-5 bg-[#060C18]/85 border border-[#E8CE82]/35 px-4 py-3 backdrop-blur-xs">
            <p className="text-xs sm:text-[15px] leading-relaxed text-[#FAF8F4] text-center">
              {activeEntry.body}
            </p>
            <p className="mt-1.5 text-[10px] font-mono text-[#E8CE82]/90 text-center tabular-nums">
              Scene {index + 1} duration: {activeEntry.durationSec.toFixed(1)}s · Synced to {activeMeta.label} voice-over pacing
            </p>
          </div>
        </div>

        {/* Dual Progress Bar: overall video + active scene */}
        <div className="bg-[#E5DFD5] h-1.5 w-full relative">
          <div
            className="h-full bg-[#9A6F26] transition-[width] duration-150"
            style={{ width: `${overallProgressPct}%` }}
          />
        </div>

        {/* Controls & Language Selector */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Row 1: 3-language selector with exact voice-over durations */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap p-0.5 bg-[#EAE4D9] rounded-sm gap-0.5">
              {LANG_ORDER.map((code) => {
                const meta = INTRO_LANGUAGES[code];
                const isSelected = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    disabled={exportLang !== null}
                    onClick={() => handleLanguageChange(code)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer transition-colors disabled:opacity-50 ${
                      isSelected
                        ? 'bg-[#0E1726] text-[#E8CE82]'
                        : 'text-[#5E5850] hover:text-[#0E1726]'
                    }`}
                  >
                    {meta.label}{' '}
                    <span className="font-mono text-[10px] opacity-85">
                      {formatMmSs(timelines[code].totalSec)}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-label={speakEnabled ? 'Mute voice narration' : 'Enable voice narration'}
              onClick={() => {
                setSpeakEnabled((prev) => {
                  const next = !prev;
                  if (!next) stopAllTimersAndSpeech();
                  return next;
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0E1726] border border-[#D8CEBE] hover:bg-[#F1EDE5] rounded-sm cursor-pointer"
            >
              {speakEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#1E5631]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#8B261D]" />
              )}
              {speakEnabled ? 'Voice On' : 'Muted'}
            </button>
          </div>

          {/* Row 2: Playback Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={exportLang !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] rounded-sm cursor-pointer disabled:opacity-50"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={handleReplay}
                disabled={exportLang !== null}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#D8CEBE] text-[#0E1726] hover:bg-[#F1EDE5] rounded-sm cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={index === 0 || exportLang !== null}
                onClick={() => {
                  setIndex((prev) => Math.max(0, prev - 1));
                  setSlideElapsedMs(0);
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-[#D8CEBE] text-[#0E1726] disabled:opacity-40 rounded-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
              {index < TUTORIAL_SLIDES.length - 1 ? (
                <button
                  type="button"
                  disabled={exportLang !== null}
                  onClick={() => {
                    setIndex((prev) => Math.min(TUTORIAL_SLIDES.length - 1, prev + 1));
                    setSlideElapsedMs(0);
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] rounded-sm cursor-pointer disabled:opacity-50"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] rounded-sm cursor-pointer"
                >
                  Done
                </button>
              )}
            </div>
          </div>

          {/* Row 3: Download Intro Video in English, Hindi & Hinglish + Captions & Script */}
          <div className="border-t border-[#E5DFD5] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E1726]">
                <Download className="w-3.5 h-3.5 text-[#8A611C]" />
                Download Intro Video (HD · EN / हिन्दी / Hinglish)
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

            {exportLang && exportProgress ? (
              <div className="bg-[#FFFFFF] border border-[#D8CEBE] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#0E1726]">
                    Rendering {INTRO_LANGUAGES[exportLang].label} HD Intro Video…{' '}
                    {exportProgress.percent}% ({formatMmSs(exportProgress.elapsedSec)} /{' '}
                    {formatMmSs(exportProgress.totalSec)})
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelExport}
                    className="text-[11px] font-semibold text-[#8B261D] hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="h-2 w-full bg-[#EAE4D9] overflow-hidden">
                  <div
                    className="h-full bg-[#0E1726] transition-[width] duration-200"
                    style={{ width: `${exportProgress.percent}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {LANG_ORDER.map((code) => {
                  const meta = INTRO_LANGUAGES[code];
                  const t = timelines[code];
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => void handleExportVideo(code)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#0E1726]/25 bg-[#FFFFFF] text-[#0E1726] hover:bg-[#0E1726] hover:text-[#E8CE82] transition-colors rounded-sm cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" />
                      {meta.label} Video ({formatMmSs(t.totalSec)})
                    </button>
                  );
                })}
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-[#5E5850]">
              Each exported HD video matches the exact narration pacing of its language with
              animated SarlaYash stage visuals, synced subtitles, and soft ambient music (instant
              .SRT captions and .TXT voice scripts are also available above). Live voice-over plays
              sentence-by-sentence here without cutoffs.
            </p>

            {videoNotice && (
              <p className="text-xs leading-relaxed text-[#1E3A5F] bg-[#FFFFFF] border border-[#D8CEBE] px-3 py-2">
                {videoNotice}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
