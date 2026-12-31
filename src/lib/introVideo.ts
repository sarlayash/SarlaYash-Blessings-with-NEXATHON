import { CHAMPIONSHIP_CONFIG, type TutorialSlide } from '../data/championship';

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
}

export const INTRO_LANGUAGES: Record<IntroLanguage, IntroLanguageMeta> = {
  en: {
    code: 'en',
    label: 'English',
    shortLabel: 'EN',
    speechLang: 'en-IN',
    speechRate: 0.94,
    wordsPerMinute: 158,
    minSlideSec: 6.5,
    paddingSec: 1.1,
    fileSuffix: 'English',
  },
  hi: {
    code: 'hi',
    label: 'हिन्दी',
    shortLabel: 'HI',
    speechLang: 'hi-IN',
    speechRate: 0.92,
    wordsPerMinute: 132,
    minSlideSec: 7.5,
    paddingSec: 1.3,
    fileSuffix: 'Hindi',
  },
  hinglish: {
    code: 'hinglish',
    label: 'Hinglish',
    shortLabel: 'Hinglish',
    speechLang: 'en-IN',
    speechRate: 0.93,
    wordsPerMinute: 146,
    minSlideSec: 7.0,
    paddingSec: 1.2,
    fileSuffix: 'Hinglish',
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

/**
 * Normalizes symbols (₹, IST, hyphenated time ranges) so speech synthesis reads
 * them smoothly and naturally without stuttering or weird pauses.
 */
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

/**
 * Splits a slide's narration into short, natural sentence/clause chunks so
 * browser speech synthesis never hits long-utterance cutoffs or choppy pacing.
 */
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
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function countPauseSeconds(text: string): number {
  const major = (text.match(/[.!?।]/g) ?? []).length;
  const minor = (text.match(/[,;—–:]/g) ?? []).length;
  return major * 0.28 + minor * 0.14;
}

/**
 * Computes voice-over–synced slide timings tailored to the natural speaking
 * speed of English, Hindi (Devanagari), and Hinglish so speech is never cut off.
 */
export function buildIntroTimeline(
  slides: TutorialSlide[],
  lang: IntroLanguage
): IntroTimeline {
  const meta = INTRO_LANGUAGES[lang];
  let cursorSec = 0;

  const entries: SlideTimelineEntry[] = slides.map((slide, index) => {
    const { title, body } = getSlideCopy(slide, lang);
    const spokenTitle = prepareSpeechText(title, lang);
    const spokenBody = prepareSpeechText(body, lang);
    const wordCount = countWords(spokenTitle) + countWords(spokenBody);
    const speechSec = (wordCount / meta.wordsPerMinute) * 60;
    const pauseSec = countPauseSeconds(`${title}. ${body}`);
    const rawDuration = speechSec + pauseSec + meta.paddingSec;
    const durationSec = Math.max(meta.minSlideSec, Math.ceil(rawDuration * 2) / 2);

    const startSec = cursorSec;
    const endSec = cursorSec + durationSec;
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

  return {
    lang,
    entries,
    totalSec: cursorSec,
    totalMs: Math.round(cursorSec * 1000),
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
      const start = formatSrtTime(entry.startSec);
      const end = formatSrtTime(Math.max(entry.startSec + 1, entry.endSec - 0.15));
      return `${idx + 1}\n${start} --> ${end}\n${entry.title}\n${entry.body}`;
    })
    .join('\n\n')
    .concat('\n');
}

export function generateIntroScriptTxt(timeline: IntroTimeline): string {
  const meta = INTRO_LANGUAGES[timeline.lang];
  const header = [
    `SarlaYash Blessings with NEXATHON — Intro Video Voice-Over Script (${meta.label})`,
    `Total Synced Duration: ${formatMmSs(timeline.totalSec)} (${timeline.totalSec.toFixed(1)}s)`,
    `Recommended Speech Rate: ${meta.speechRate}x`,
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

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function pickRecorderMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', ext: 'webm' };
}

export interface RenderIntroVideoOptions {
  timeline: IntroTimeline;
  onProgress: (info: { percent: number; elapsedSec: number; totalSec: number }) => void;
  signal: AbortSignal;
}

/**
 * Renders a 1280×720 HD animated Intro Video synchronized to the selected
 * language's voice-over duration, complete with the locked SarlaYash emblem,
 * golden stage shimmer, on-screen captions, and soft ambient audio bed.
 */
export async function renderAndDownloadIntroVideo(
  opts: RenderIntroVideoOptions
): Promise<{ filename?: string; cancelled?: boolean; error?: string }> {
  const { timeline, onProgress, signal } = opts;
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    return {
      error:
        'Video export is not supported in this browser. Use Chrome or Edge, or download the .SRT captions and .TXT script.',
    };
  }

  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { error: 'Could not initialize video canvas.' };
  }

  // Preload official emblem + slide images
  const logoImg = await loadHtmlImage(CHAMPIONSHIP_CONFIG.assets.officialLogo);
  const slideImages = await Promise.all(
    timeline.entries.map((entry) => loadHtmlImage(entry.slide.image))
  );

  // Soft warm harmonic ambient audio track (safe across all browsers)
  let audioCtx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let oscillators: OscillatorNode[] = [];
  const canvasStream = canvas.captureStream(30);
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  try {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxCtor) {
      audioCtx = new AudioCtxCtor();
      const dest = audioCtx.createMediaStreamDestination();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.0;
      masterGain.connect(dest);

      // Gentle low royal pad chord (C3 + G3 + E4)
      const freqs = [130.81, 196.0, 329.63];
      freqs.forEach((freq, idx) => {
        if (!audioCtx || !masterGain) return;
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = idx === 2 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        g.gain.value = idx === 0 ? 0.035 : idx === 1 ? 0.022 : 0.012;
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        oscillators.push(osc);
      });

      const now = audioCtx.currentTime;
      masterGain.gain.linearRampToValueAtTime(0.65, now + 1.5);
      tracks.push(...dest.stream.getAudioTracks());
    }
  } catch {
    // Proceed video-only if audio context is restricted
  }

  const combinedStream = new MediaStream(tracks);
  const picked = pickRecorderMimeType();
  const meta = INTRO_LANGUAGES[timeline.lang];
  const filename = `NEXATHON-Intro-${meta.fileSuffix}.${picked.ext}`;

  let recorder: MediaRecorder;
  try {
    recorder = picked.mimeType
      ? new MediaRecorder(combinedStream, {
          mimeType: picked.mimeType,
          videoBitsPerSecond: 2_800_000,
        })
      : new MediaRecorder(combinedStream);
  } catch {
    oscillators.forEach((o) => {
      try {
        o.stop();
      } catch {
        // ignore
      }
    });
    if (audioCtx) void audioCtx.close();
    return { error: 'Your browser could not start the video recorder.' };
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  // Seed golden shimmer particles
  const dust = Array.from({ length: 42 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: Math.random() * 2.4 + 0.8,
    vy: -(Math.random() * 0.45 + 0.12),
    vx: (Math.random() - 0.5) * 0.25,
    phase: Math.random() * Math.PI * 2,
  }));

  const drawFrame = (elapsedMs: number) => {
    const elapsedSec = Math.min(timeline.totalSec, elapsedMs / 1000);
    const activeEntry =
      timeline.entries.find((e) => elapsedSec >= e.startSec && elapsedSec < e.endSec) ??
      timeline.entries[timeline.entries.length - 1];
    const localProgress = Math.max(
      0,
      Math.min(1, (elapsedSec - activeEntry.startSec) / activeEntry.durationSec)
    );
    const fadeIn = Math.min(1, (elapsedSec - activeEntry.startSec) / 0.55);
    const fadeOut = Math.min(1, (activeEntry.endSec - elapsedSec) / 0.55);
    const sceneAlpha = Math.max(0.05, Math.min(1, Math.min(fadeIn, fadeOut)));

    // Deep royal navy backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#070D19');
    bgGrad.addColorStop(0.55, '#0E1726');
    bgGrad.addColorStop(1, '#091120');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle Ken Burns artwork on full stage
    const img = slideImages[activeEntry.index];
    if (img) {
      ctx.save();
      ctx.globalAlpha = 0.34 * sceneAlpha;
      const scale = 1.04 + localProgress * 0.08;
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxAspect = width / height;
      let drawW = width * scale;
      let drawH = height * scale;
      if (imgAspect > boxAspect) {
        drawH = height * scale;
        drawW = drawH * imgAspect;
      } else {
        drawW = width * scale;
        drawH = drawW / imgAspect;
      }
      ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
      ctx.restore();
    }

    // Dark gradient vignette for crisp text readability
    const vig = ctx.createLinearGradient(0, 0, 0, height);
    vig.addColorStop(0, 'rgba(7,13,25,0.75)');
    vig.addColorStop(0.45, 'rgba(7,13,25,0.42)');
    vig.addColorStop(1, 'rgba(7,13,25,0.92)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Ambient golden dust
    for (const p of dust) {
      p.x += p.vx;
      p.y += p.vy;
      p.phase += 0.04;
      if (p.y < -10) p.y = height + 10;
      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;
      ctx.save();
      ctx.globalAlpha = (0.3 + 0.35 * Math.sin(p.phase)) * sceneAlpha;
      ctx.fillStyle = '#E8CE82';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Outer subtle gold hairline frame
    ctx.strokeStyle = 'rgba(232,206,130,0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 28, width - 56, height - 56);

    // Top bar: locked SarlaYash emblem + brand + language badge
    if (logoImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(82, 82, 32, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logoImg, 50, 50, 64, 64);
      ctx.restore();
      ctx.strokeStyle = '#E8CE82';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(82, 82, 33, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#E8CE82';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SARLAYASH BLESSINGS  ·  NEXATHON', 132, 76);
    ctx.fillStyle = '#C9D3E3';
    ctx.font = '500 14px "IBM Plex Mono", monospace';
    ctx.fillText(
      `STEP ${activeEntry.slide.step}   ·   ${meta.label.toUpperCase()} EDITION   ·   ₹11,000 / MONTH`,
      132,
      100
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#E8CE82';
    ctx.font = '500 15px "IBM Plex Mono", monospace';
    ctx.fillText(`${formatMmSs(elapsedSec)} / ${formatMmSs(timeline.totalSec)}`, width - 56, 86);

    // Center Slide Title
    ctx.save();
    ctx.globalAlpha = sceneAlpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFF7E0';
    ctx.font = '600 58px "Cormorant Garamond", Georgia, serif';
    const titleLines = wrapLines(ctx, activeEntry.title, width - 220).slice(0, 2);
    const titleBaseY = 278;
    titleLines.forEach((ln, i) => {
      ctx.fillText(ln, width / 2, titleBaseY + i * 64);
    });

    // Gold rule divider
    ctx.strokeStyle = '#E8CE82';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 70, titleBaseY + titleLines.length * 64 - 28);
    ctx.lineTo(width / 2 + 70, titleBaseY + titleLines.length * 64 - 28);
    ctx.stroke();

    // Subtitle caption box synced to voice-over script
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    const bodyLines = wrapLines(ctx, activeEntry.body, width - 220).slice(0, 4);
    const captionTop = 442;
    const captionH = Math.max(100, bodyLines.length * 42 + 44);
    ctx.fillStyle = 'rgba(6, 12, 24, 0.80)';
    ctx.fillRect(88, captionTop, width - 176, captionH);
    ctx.strokeStyle = 'rgba(232, 206, 130, 0.40)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(88, captionTop, width - 176, captionH);

    ctx.fillStyle = '#F7F3E8';
    bodyLines.forEach((ln, i) => {
      ctx.fillText(ln, width / 2, captionTop + 48 + i * 40);
    });
    ctx.restore();

    // Bottom overall timeline bar
    const overallPct = Math.min(1, elapsedMs / timeline.totalMs);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(56, height - 56, width - 112, 6);
    ctx.fillStyle = '#E8CE82';
    ctx.fillRect(56, height - 56, (width - 112) * overallPct, 6);
  };

  return new Promise((resolve) => {
    let rafId = 0;
    let finished = false;

    const cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      oscillators.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
      canvasStream.getTracks().forEach((t) => t.stop());
    };

    const onAbort = () => {
      if (finished) return;
      finished = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
      resolve({ cancelled: true });
    };

    signal.addEventListener('abort', onAbort, { once: true });

    recorder.onstop = () => {
      signal.removeEventListener('abort', onAbort);
      cleanup();
      if (finished) return;
      finished = true;
      const blob = new Blob(chunks, {
        type: picked.mimeType || 'video/webm',
      });
      triggerBlobDownload(blob, filename);
      onProgress({
        percent: 100,
        elapsedSec: timeline.totalSec,
        totalSec: timeline.totalSec,
      });
      resolve({ filename });
    };

    recorder.onerror = () => {
      signal.removeEventListener('abort', onAbort);
      cleanup();
      if (finished) return;
      finished = true;
      resolve({ error: 'Recording failed unexpectedly. Please try again.' });
    };

    drawFrame(0);
    recorder.start(250);
    const startTs = performance.now();

    const step = (now: number) => {
      if (finished || signal.aborted) return;
      const elapsedMs = now - startTs;
      drawFrame(elapsedMs);
      onProgress({
        percent: Math.min(99, Math.round((elapsedMs / timeline.totalMs) * 100)),
        elapsedSec: Math.min(timeline.totalSec, elapsedMs / 1000),
        totalSec: timeline.totalSec,
      });

      if (elapsedMs >= timeline.totalMs) {
        if (audioCtx && masterGain) {
          masterGain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.3);
        }
        setTimeout(() => {
          try {
            if (recorder.state !== 'inactive') recorder.stop();
          } catch {
            // ignore
          }
        }, 200);
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
  });
}
