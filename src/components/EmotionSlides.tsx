import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface EmotionSlideItem {
  emoji: string;
  label: string;
  prompt: string;
  hint: string;
}

const SLIDES: EmotionSlideItem[] = [
  {
    emoji: '😰',
    label: 'Feeling Stressed',
    prompt: "I'm feeling overwhelmed and stressed with everything going on right now.",
    hint: 'Get a calm breathing reset & supportive step',
  },
  {
    emoji: '🤩',
    label: 'Celebrating Joy',
    prompt: 'I just had a really happy moment and want to share my excitement!',
    hint: 'Celebrate your win with cheers & encouragement',
  },
  {
    emoji: '😔',
    label: 'Feeling Lonely',
    prompt: 'Honestly, I feel lonely today and could really use someone to talk to.',
    hint: 'Warm, attentive company without judgment',
  },
  {
    emoji: '😠',
    label: 'Frustrated or Angry',
    prompt: "I'm really frustrated right now and trying to cool down.",
    hint: 'Talk it out calmly in a safe space',
  },
  {
    emoji: '🤔',
    label: 'Feeling Confused',
    prompt: "I'm feeling stuck and confused about what to do next.",
    hint: 'Sort out your thoughts step by step',
  },
  {
    emoji: '😌',
    label: 'Peaceful & Grateful',
    prompt: "I'm feeling calm and grateful for how today turned out.",
    hint: 'Reflect on what made today meaningful',
  },
];

interface EmotionSlidesProps {
  onPickPrompt: (prompt: string) => void;
}

export function EmotionSlides({ onPickPrompt }: EmotionSlidesProps) {
  const [page, setPage] = useState(0);
  const perPage = 2;
  const totalPages = Math.ceil(SLIDES.length / perPage);

  const prevSlide = () => setPage((p) => (p === 0 ? totalPages - 1 : p - 1));
  const nextSlide = () => setPage((p) => (p + 1) % totalPages);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Slide through moods or write freely below:
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={prevSlide}
            aria-label="Previous mood slide"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums px-1">
            {page + 1} / {totalPages}
          </span>
          <button
            type="button"
            onClick={nextSlide}
            aria-label="Next mood slide"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal 2D Slide Viewport */}
      <div className="overflow-hidden rounded-xl">
        <div
          className="flex transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ transform: `translateX(-${page * 100}%)` }}
        >
          {Array.from({ length: totalPages }).map((_, pageIdx) => {
            const pair = SLIDES.slice(pageIdx * perPage, pageIdx * perPage + perPage);
            return (
              <div
                key={pageIdx}
                className="w-full shrink-0 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                {pair.map((slide) => (
                  <button
                    key={slide.label}
                    type="button"
                    onClick={() => onPickPrompt(slide.prompt)}
                    className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50/40 dark:hover:bg-rose-950/20 px-4 py-3.5 transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="text-2xl leading-none group-hover:scale-110 transition-transform duration-200"
                        aria-hidden="true"
                      >
                        {slide.emoji}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {slide.label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {slide.hint}
                    </p>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
