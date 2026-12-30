import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2, VolumeX, X } from 'lucide-react';
import { TUTORIAL_SLIDES } from '../data/championship';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

export function TutorialModal({ open, onClose }: TutorialModalProps) {
  const [index, setIndex] = useState(0);
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [speakEnabled, setSpeakEnabled] = useState(false);

  const slide = TUTORIAL_SLIDES[index];

  useEffect(() => {
    if (!open) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !speakEnabled) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const text = lang === 'hi' ? slide.bodyHi : slide.bodyEn;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.rate = 0.94;
      window.speechSynthesis.speak(utterance);
    }
  }, [open, speakEnabled, index, lang, slide.bodyEn, slide.bodyHi]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#0E1726]/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
    >
      <div className="bg-[#FAF8F4] border border-[#D8CEBE] w-full max-w-2xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 bg-[#0E1726] text-white flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-mono text-[#E8CE82]">{slide.step}</p>
            <h3 id="guided-tour-title" className="font-serif text-2xl font-semibold">
              {lang === 'hi' ? slide.titleHi : slide.titleEn}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="w-9 h-9 inline-flex items-center justify-center text-[#E5DFD5] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="aspect-[16/9] bg-[#0E1726] relative overflow-hidden">
          <img
            src={slide.image}
            alt={slide.titleEn}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-6 space-y-5">
          <p className="text-[15px] leading-relaxed text-[#2B2825] min-h-[3.5rem]">
            {lang === 'hi' ? slide.bodyHi : slide.bodyEn}
          </p>

          <div className="h-1 w-full bg-[#E5DFD5]">
            <div
              className="h-full bg-[#9A6F26] transition-all duration-300"
              style={{ width: `${((index + 1) / TUTORIAL_SLIDES.length) * 100}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <div className="inline-flex p-0.5 bg-[#EAE4D9] rounded-sm">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                    lang === 'en' ? 'bg-white text-[#0E1726]' : 'text-[#5E5850]'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang('hi')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                    lang === 'hi' ? 'bg-white text-[#0E1726]' : 'text-[#5E5850]'
                  }`}
                >
                  हिन्दी
                </button>
              </div>

              <button
                type="button"
                aria-label={speakEnabled ? 'Mute voice narration' : 'Enable voice narration'}
                onClick={() => setSpeakEnabled((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#5E5850] border border-[#D8CEBE] hover:text-[#0E1726] rounded-sm cursor-pointer"
              >
                {speakEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                {speakEnabled ? 'Audio On' : 'Listen'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-[#D8CEBE] text-[#0E1726] disabled:opacity-40 rounded-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
              {index < TUTORIAL_SLIDES.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setIndex((prev) => Math.min(TUTORIAL_SLIDES.length - 1, prev + 1))
                  }
                  className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] rounded-sm cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold bg-[#0E1726] text-[#FAF8F4] hover:bg-[#1E3A5F] rounded-sm cursor-pointer"
                >
                  Finish
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
