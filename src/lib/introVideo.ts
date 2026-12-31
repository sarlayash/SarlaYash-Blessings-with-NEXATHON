import type { TutorialSlide } from '../data/championship';

export type IntroLanguage = 'en' | 'hi' | 'hinglish';

export interface IntroLanguageMeta {
  code: IntroLanguage;
  label: string;
  shortLabel: string;
  speechLang: string;
  speechRate: number;
  wordsPerMinute: number;
  minSlideSec: number;
  paddingSec: number;
  fileSuffix: string;
  videoFilename: string;
  videoUrl: string;
  videoSizeMb: number;
  realTotalSec: number;
  realSlideBounds: ReadonlyArray<{ startSec: number; endSec: number; durationSec: number }>;
}

const BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL
    ? import.meta.env.BASE_URL
    : './';

function resolveVideoUrl(filename: string): string {
  const normalizedBase = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
  return `${normalizedBase}videos/${filename}`;
}

/**
 * Real studio-voiced HD MP4 intro videos (H.264 + AAC 44.1 kHz stereo, zero noise)
 * with exact per-slide start/end timestamps matching the baked-in human voice-over.
 */
export const INTRO_LANGUAGES: Record<IntroLanguage, IntroLanguageMeta> = {
  en: {
    code: 'en',
    label: 'English',
    shortLabel: 'EN',
    speechLang: 'en-IN',
    speechRate: 1.0,
    wordsPerMinute: 158,
    minSlideSec: 6.5,
    paddingSec: 0.8,
    fileSuffix: 'English',
    videoFilename: 'NEXATHON-Intro-English.mp4',
    videoUrl: resolveVideoUrl('NEXATHON-Intro-English.mp4'),
    videoSizeMb: 2.9,
    realTotalSec: 81.0,
    realSlideBounds: [
      { startSec: 0, endSec: 13.87, durationSec: 13.87 },
      { startSec: 13.87, endSec: 25.41, durationSec: 11.54 },
      { startSec: 25.41, endSec: 43.21, durationSec: 17.8 },
      { startSec: 43.21, endSec: 54.83, durationSec: 11.62 },
      { startSec: 54.83, endSec: 66.56, durationSec: 11.73 },
      { startSec: 66.56, endSec: 81.0, durationSec: 14.44 },
    ],
  },
  hi: {
    code: 'hi',
    label: 'हिन्दी',
    shortLabel: 'HI',
    speechLang: 'hi-IN',
    speechRate: 1.0,
    wordsPerMinute: 132,
    minSlideSec: 7.5,
    paddingSec: 0.8,
    fileSuffix: 'Hindi',
    videoFilename: 'NEXATHON-Intro-Hindi.mp4',
    videoUrl: resolveVideoUrl('NEXATHON-Intro-Hindi.mp4'),
    videoSizeMb: 2.7,
    realTotalSec: 82.88,
    realSlideBounds: [
      { startSec: 0, endSec: 13.49, durationSec: 13.49 },
      { startSec: 13.49, endSec: 23.65, durationSec: 10.16 },
      { startSec: 23.65, endSec: 41.36, durationSec: 17.71 },
      { startSec: 41.36, endSec: 52.87, durationSec: 11.51 },
      { startSec: 52.87, endSec: 68.69, durationSec: 15.82 },
      { startSec: 68.69, endSec: 82.88, durationSec: 14.19 },
    ],
  },
  hinglish: {
    code: 'hinglish',
    label: 'Hinglish',
    shortLabel: 'Hinglish',
    speechLang: 'en-IN',
    speechRate: 1.0,
    wordsPerMinute: 146,
    minSlideSec: 7.0,
    paddingSec: 0.8,
    fileSuffix: 'Hinglish',
    videoFilename: 'NEXATHON-Intro-Hinglish.mp4',
    videoUrl: resolveVideoUrl('NEXATHON-Intro-Hinglish.mp4'),
    videoSizeMb: 2.9,
    realTotalSec: 79.58,
    realSlideBounds: [
      { startSec: 0, endSec: 15.18, durationSec: 15.18 },
      { startSec: 15.18, endSec: 27.06, durationSec: 11.88 },
      { startSec: 27.06, endSec: 42.2, durationSec: 15.14 },
      { startSec: 42.2, endSec: 53.81, durationSec: 11.61 },
      { startSec: 53.81, endSec: 66.54, durationSec: 12.73 },
      { startSec: 66.54, endSec: 79.58, durationSec: 13.04 },
    ],
  },
};

export interface SlideTimelineEntry {
  index: number;
  slide: TutorialSlide;
  title: string;
  body: string;
  wordCount: number;
  durationSec: number;
  durationMs: number;
  startSec: number;
  endSec: number;
}

export interface IntroTimeline {
  lang: IntroLanguage;
  entries: SlideTimelineEntry[];
  totalSec: number;
  totalMs: number;
}

export function getSlideCopy(
  slide: TutorialSlide,
  lang: IntroLanguage
): { title: string; body: string } {
  if (lang === 'hi') {
    return { title: slide.titleHi, body: slide.bodyHi };
  }
  if (lang === 'hinglish') {
    return { title: slide.titleHinglish, body: slide.bodyHinglish };
  }
  return { title: slide.titleEn, body: slide.bodyEn };
}

export function prepareSpeechText(text: string, lang: IntroLanguage): string {
  let clean = text.trim();
  if (lang === 'hi') {
    clean = clean
      .replace(/₹\s*11,000/g, 'ग्यारह हजार रुपये')
      .replace(/₹\s*199/g, 'एक सौ निन्यानवे रुपये')
      .replace(/₹\s*([\d,]+)/g, '$1 रुपये')
      .replace(/\bIST\b/g, 'भारतीय समय')
      .replace(/\bQR\b/g, 'क्यू आर')
      .replace(/\bUPI\b/g, 'यू पी आई')
      .replace(/\bUTR\b/g, 'यू टी आर')
      .replace(/\bNEXATHON\b/g, 'नेक्साथॉन');
  } else if (lang === 'hinglish') {
    clean = clean
      .replace(/₹\s*11,000/g, '11 thousand rupees')
      .replace(/₹\s*199/g, '199 rupees')
      .replace(/₹\s*([\d,]+)/g, '$1 rupees')
      .replace(/\bIST\b/g, 'I S T')
      .replace(/\bQR\b/g, 'Q R')
      .replace(/\bUPI\b/g, 'U P I')
      .replace(/\bUTR\b/g, 'U T R')
      .replace(/\bNEXATHON\b/g, 'Nexathon');
  } else {
    clean = clean
      .replace(/₹\s*11,000/g, '11,000 rupees')
      .replace(/₹\s*199/g, '199 rupees')
      .replace(/₹\s*([\d,]+)/g, '$1 rupees')
      .replace(/\bIST\b/g, 'Indian Standard Time')
      .replace(/\bNEXATHON\b/g, 'Nexathon');
  }
  return clean.replace(/\s+/g, ' ').trim();
}

export function splitNarrationChunks(text: string, maxChars = 135): string[] {
  const sentences = text
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      chunks.push(sentence);
      continue;
    }
    const clauses = sentence
      .split(/(?<=[,;:])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);
    let current = '';
    for (const clause of clauses) {
      if (!current) {
        current = clause;
      } else if (current.length + 1 + clause.length <= maxChars) {
        current = `${current} ${clause}`;
      } else {
        chunks.push(current);
        current = clause;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks.length > 0 ? chunks : [text.trim()];
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Builds the exact intro timeline synced 1:1 with the studio-voiced HD MP4 files.
 */
export function buildIntroTimeline(
  slides: TutorialSlide[],
  lang: IntroLanguage
): IntroTimeline {
  const meta = INTRO_LANGUAGES[lang];
  let cursorSec = 0;

  const entries: SlideTimelineEntry[] = slides.map((slide, index) => {
    const { title, body } = getSlideCopy(slide, lang);
    const wordCount = countWords(prepareSpeechText(title, lang)) + countWords(prepareSpeechText(body, lang));
    const exact = meta.realSlideBounds[index];
    const startSec = exact ? exact.startSec : cursorSec;
    const durationSec = exact ? exact.durationSec : meta.minSlideSec;
    const endSec = exact ? exact.endSec : startSec + durationSec;
    cursorSec = endSec;

    return {
      index,
      slide,
      title,
      body,
      wordCount,
      durationSec,
      durationMs: Math.round(durationSec * 1000),
      startSec,
      endSec,
    };
  });

  const totalSec = meta.realSlideBounds.length === slides.length ? meta.realTotalSec : cursorSec;

  return {
    lang,
    entries,
    totalSec,
    totalMs: Math.round(totalSec * 1000),
  };
}

export function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatSrtTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const wholeSecs = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(wholeSecs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function generateIntroSrt(timeline: IntroTimeline): string {
  return timeline.entries
    .map((entry, idx) => {
      const start = formatSrtTime(entry.startSec + 0.2);
      const end = formatSrtTime(Math.max(entry.startSec + 1, entry.endSec - 0.3));
      return `${idx + 1}\n${start} --> ${end}\n${entry.title}\n${entry.body}`;
    })
    .join('\n\n')
    .concat('\n');
}

export function generateIntroScriptTxt(timeline: IntroTimeline): string {
  const meta = INTRO_LANGUAGES[timeline.lang];
  const header = [
    `SarlaYash Blessings with NEXATHON — Intro Video Voice-Over Script (${meta.label})`,
    `Video File: ${meta.videoFilename} (HD 1280x720 H.264 + Real Voice AAC Audio)`,
    `Total Duration: ${formatMmSs(timeline.totalSec)} (${timeline.totalSec.toFixed(1)}s)`,
    `========================================================================`,
    '',
  ].join('\n');

  const body = timeline.entries
    .map(
      (entry) =>
        `[${entry.slide.step}] ${formatMmSs(entry.startSec)} – ${formatMmSs(entry.endSec)} (${entry.durationSec.toFixed(1)}s)\nTitle: ${entry.title}\nVoice-Over: ${entry.body}\n`
    )
    .join('\n');

  return `${header}${body}`;
}

export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  lang: IntroLanguage
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const preferredTags =
    lang === 'hi'
      ? ['hi-in', 'hi']
      : lang === 'hinglish'
      ? ['en-in', 'hi-in', 'en-gb', 'en-us']
      : ['en-in', 'en-gb', 'en-us', 'en'];

  for (const tag of preferredTags) {
    const exactNatural = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith(tag) &&
        /google|microsoft|natural|neural|samantha|rishi|lekha|veena|swara|madhur|neerja/i.test(
          v.name
        )
    );
    if (exactNatural) return exactNatural;
    const anyMatch = voices.find((v) => v.lang.toLowerCase().startsWith(tag));
    if (anyMatch) return anyMatch;
  }
  return voices[0] ?? null;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadIntroSrt(timeline: IntroTimeline): void {
  const meta = INTRO_LANGUAGES[timeline.lang];
  const blob = new Blob([generateIntroSrt(timeline)], {
    type: 'application/x-subrip;charset=utf-8;',
  });
  triggerBlobDownload(blob, `NEXATHON-Intro-Captions-${meta.fileSuffix}.srt`);
}

export function downloadIntroScriptTxt(timeline: IntroTimeline): void {
  const meta = INTRO_LANGUAGES[timeline.lang];
  const blob = new Blob([generateIntroScriptTxt(timeline)], {
    type: 'text/plain;charset=utf-8;',
  });
  triggerBlobDownload(blob, `NEXATHON-Intro-Script-${meta.fileSuffix}.txt`);
}

/**
 * Instantly downloads the real, pre-rendered HD MP4 intro video with clear
 * spoken human voice-over baked directly inside (H.264 + AAC stereo, zero noise).
 */
export async function downloadIntroVideoFile(
  lang: IntroLanguage
): Promise<{ filename?: string; sizeMb?: number; directUrl: string; usedFallback?: boolean; error?: string }> {
  const meta = INTRO_LANGUAGES[lang];
  if (typeof document === 'undefined') {
    return { directUrl: meta.videoUrl, error: 'Download is only available in a browser.' };
  }

  // Tier 1: Fetch real bytes as typed video/mp4 Blob for guaranteed filename & offline save
  try {
    const res = await fetch(meta.videoUrl, { cache: 'force-cache' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const rawBlob = await res.blob();
    if (rawBlob.size < 10_000) {
      throw new Error('Incomplete video file received.');
    }
    const mp4Blob =
      rawBlob.type === 'video/mp4' ? rawBlob : new Blob([rawBlob], { type: 'video/mp4' });
    triggerBlobDownload(mp4Blob, meta.videoFilename);
    return {
      filename: meta.videoFilename,
      sizeMb: Number((mp4Blob.size / (1024 * 1024)).toFixed(2)),
      directUrl: meta.videoUrl,
    };
  } catch {
    // Tier 2: Direct native <a download> fallback (works even under strict fetch/CORS policies)
    try {
      const a = document.createElement('a');
      a.href = meta.videoUrl;
      a.download = meta.videoFilename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return {
        filename: meta.videoFilename,
        sizeMb: meta.videoSizeMb,
        directUrl: meta.videoUrl,
        usedFallback: true,
      };
    } catch {
      return {
        directUrl: meta.videoUrl,
        error: `Use the direct link below to save ${meta.videoFilename}.`,
      };
    }
  }
}
