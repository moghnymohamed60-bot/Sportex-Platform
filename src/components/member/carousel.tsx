'use client';
import { useTranslations } from 'next-intl';
import { Children, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { cx } from '@/lib/cx';

/** Slides beside each other. They can be swiped, or moved with the buttons. */
export function Carousel({ label, children }: { label: string; children: ReactNode }) {
  const t = useTranslations('home');
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const slides = Children.toArray(children);
  const show = (next: number) => {
    const wanted = (next + slides.length) % slides.length;
    const element = track.current;
    const slide = element?.children[wanted] as HTMLElement | undefined;
    if (element && slide) element.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
  };
  const arrow =
    'grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30';
  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      className="on-navy relative"
    >
      <ul
        ref={track}
        onScroll={({ currentTarget: { scrollLeft, clientWidth } }) =>
          setIndex(Math.round(Math.abs(scrollLeft) / clientWidth))
        }
        className="relative flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto rounded-[18px]"
      >
        {slides.map((slide, position) => (
          <li
            key={position}
            aria-roledescription="slide"
            inert={position !== index}
            className="w-full shrink-0 snap-start"
          >
            {slide}
          </li>
        ))}
      </ul>
      {slides.length > 1 && (
        <div className="absolute end-4 bottom-4 flex items-center gap-3">
          <button
            type="button"
            className={arrow}
            aria-label={t('previous')}
            onClick={() => show(index - 1)}
          >
            <Icon name="chevron" className="size-5 rotate-180" />
          </button>
          <span className="flex gap-1.5" aria-hidden>
            {slides.map((_, position) => (
              <span
                key={position}
                className={cx(
                  'h-2 rounded-full transition-all',
                  position === index ? 'w-5 bg-lime' : 'w-2 bg-white/60',
                )}
              />
            ))}
          </span>
          <button
            type="button"
            className={arrow}
            aria-label={t('next')}
            onClick={() => show(index + 1)}
          >
            <Icon name="chevron" />
          </button>
        </div>
      )}
    </div>
  );
}
