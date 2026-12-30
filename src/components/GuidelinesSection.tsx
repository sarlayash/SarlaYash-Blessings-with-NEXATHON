import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  FAQ_ITEMS,
  PRIVACY_POINTS,
  TERMS_POINTS,
} from '../data/championship';

export function GuidelinesSection() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section
      id="guidelines"
      className="scroll-mt-16 bg-[#FAF8F4] border-b border-[#E5DFD5] py-20 lg:py-24"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-20">
        {/* FAQ Accordion */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4 space-y-3">
            <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
              Frequently Asked
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0E1726] leading-tight">
              Clear rules before the starting line.
            </h2>
            <p className="text-sm text-[#5E5850] leading-relaxed">
              Essential details on eligibility, the ₹11,000 monthly prize, payment review, and
              credential verification.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-[#E5DFD5] border-y border-[#E5DFD5]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                  >
                    <span className="font-serif text-xl sm:text-2xl font-semibold text-[#0E1726] group-hover:text-[#1E3A5F] transition-colors">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-[#8A611C] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-6 text-sm leading-relaxed text-[#5E5850] max-w-2xl">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Terms & Privacy side by side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <article className="bg-[#FFFFFF] border border-[#E5DFD5] p-6 sm:p-8 space-y-5">
            <div className="border-b border-[#E5DFD5] pb-4">
              <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
                Charter Policy · Version 2.0
              </p>
              <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0E1726] mt-1">
                Terms &amp; Competition Rules
              </h3>
            </div>
            <ol className="space-y-3 text-sm leading-relaxed text-[#5E5850] list-decimal list-inside">
              {TERMS_POINTS.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ol>
          </article>

          <article className="bg-[#FFFFFF] border border-[#E5DFD5] p-6 sm:p-8 space-y-5 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="border-b border-[#E5DFD5] pb-4">
                <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
                  Data Stewardship
                </p>
                <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0E1726] mt-1">
                  Privacy Policy
                </h3>
              </div>
              <ul className="space-y-3 text-sm leading-relaxed text-[#5E5850]">
                {PRIVACY_POINTS.map((point) => (
                  <li key={point} className="flex items-start gap-3">
                    <span
                      className="mt-2 w-1.5 h-1.5 bg-[#0E1726] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="pt-5 border-t border-[#E5DFD5] text-xs text-[#5E5850] leading-relaxed">
              By submitting registration, you acknowledge these governing rules and consent to
              operational verification for your chosen monthly edition.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
