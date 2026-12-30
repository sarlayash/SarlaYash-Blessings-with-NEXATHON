import { useState } from 'react';
import {
  ASSESSMENT_PILLARS,
  CHAMPIONSHIP_TRACKS,
} from '../data/championship';

export function TracksSection() {
  const [selectedId, setSelectedId] = useState<string>(CHAMPIONSHIP_TRACKS[0].id);
  const activeTrack =
    CHAMPIONSHIP_TRACKS.find((t) => t.id === selectedId) ?? CHAMPIONSHIP_TRACKS[0];

  return (
    <section
      id="championship"
      className="bg-[#FAF8F4] border-b border-[#E5DFD5] py-20 lg:py-24"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-20">
        {/* 3-Pillar Architecture */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4 space-y-4">
            <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
              Championship Design
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0E1726] leading-tight">
              Three dimensions of real career readiness.
            </h2>
            <p className="text-[15px] leading-relaxed text-[#5E5850]">
              Rather than rewarding isolated syntax drills, NEXATHON assesses analytical
              composure, engineering rigor, and clear executive communication in a single
              verified 180-minute sitting.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-[#E5DFD5] border-y border-[#E5DFD5]">
            {ASSESSMENT_PILLARS.map((pillar) => (
              <div
                key={pillar.index}
                className="py-7 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-baseline"
              >
                <span className="sm:col-span-2 font-mono text-xs text-[#8A611C] tabular-nums">
                  {pillar.index}.
                </span>
                <div className="sm:col-span-10 space-y-2">
                  <h3 className="font-serif text-2xl font-semibold text-[#0E1726]">
                    {pillar.title}
                  </h3>
                  <p className="text-sm font-medium text-[#141311]">{pillar.summary}</p>
                  <p className="text-sm leading-relaxed text-[#5E5850] max-w-2xl">
                    {pillar.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Specialist Track Explorer */}
        <div id="tracks" className="scroll-mt-20 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5DFD5] pb-6">
            <div className="space-y-2">
              <p className="text-xs font-medium tracking-[0.14em] text-[#8A611C]">
                Specialist Tracks
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0E1726]">
                Choose your monthly arena.
              </h2>
            </div>
            <p className="text-sm text-[#5E5850] max-w-md">
              Select a discipline to inspect the 180-minute examination blueprint and scoring
              weights.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Track Selector Rail */}
            <div
              role="tablist"
              aria-label="Championship specialist tracks"
              className="lg:col-span-4 divide-y divide-[#E5DFD5] border border-[#E5DFD5] bg-[#FFFFFF]"
            >
              {CHAMPIONSHIP_TRACKS.map((track) => {
                const isSelected = track.id === activeTrack.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedId(track.id)}
                    className={`w-full text-left px-5 py-4 transition-colors flex items-baseline justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-[#0E1726] text-[#FAF8F4]'
                        : 'bg-[#FFFFFF] text-[#141311] hover:bg-[#F1EDE5]'
                    }`}
                  >
                    <span className="flex items-baseline gap-3 min-w-0">
                      <span
                        className={`font-mono text-xs tabular-nums shrink-0 ${
                          isSelected ? 'text-[#E8CE82]' : 'text-[#8A611C]'
                        }`}
                      >
                        {track.index}
                      </span>
                      <span className="text-sm font-medium truncate">{track.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right Active Blueprint */}
            <div
              role="tabpanel"
              className="lg:col-span-8 bg-[#FFFFFF] border border-[#E5DFD5] p-6 sm:p-10 space-y-8"
            >
              <div className="space-y-3 border-b border-[#E5DFD5] pb-6">
                <p className="font-mono text-xs text-[#8A611C] tabular-nums">
                  Track {activeTrack.index} · {activeTrack.durationBreakdown}
                </p>
                <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0E1726]">
                  {activeTrack.name}
                </h3>
                <p className="text-[15px] leading-relaxed text-[#5E5850] max-w-2xl">
                  {activeTrack.subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <h4 className="text-xs font-semibold tracking-[0.1em] text-[#0E1726]">
                    Assessment Scope
                  </h4>
                  <ul className="space-y-3 text-sm leading-relaxed text-[#5E5850]">
                    {activeTrack.focusAreas.map((item) => (
                      <li key={item} className="flex items-start gap-3">
                        <span className="mt-2 w-1.5 h-1.5 bg-[#9A6F26] shrink-0" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-4">
                  <h4 className="text-xs font-semibold tracking-[0.1em] text-[#0E1726]">
                    Evaluation Weights
                  </h4>
                  <div className="space-y-4">
                    {activeTrack.evaluationWeights.map((weight) => (
                      <div key={weight.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="text-[#141311] font-medium">{weight.label}</span>
                          <span className="font-mono text-[#8A611C] tabular-nums">
                            {weight.percentage}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[#F1EDE5] overflow-hidden">
                          <div
                            className="h-full bg-[#0E1726] transition-all duration-300"
                            style={{ width: `${weight.percentage}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5DFD5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E5850]">
                <span>Role alignment: {activeTrack.careerSignal}</span>
                <span className="font-mono text-[#0E1726] tabular-nums">
                  180 min · 100 pts max
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
