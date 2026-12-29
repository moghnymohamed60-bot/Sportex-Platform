import { useTranslations } from 'next-intl';
import { cx } from '@/lib/cx';

interface LogoProps {
  /** The colour of the background it stands on. */
  on: 'navy' | 'white';
  className?: string;
  tagline?: boolean;
}

/** The Track Loop symbol with the name. Set the height with a font size on `className`. */
export function Logo({ on, className = 'text-2xl', tagline }: LogoProps) {
  const t = useTranslations('app');
  const outer = on === 'navy' ? 'stroke-white' : 'stroke-navy';
  return (
    <span className={cx('inline-flex items-center gap-[0.3em] leading-none', className)} dir="ltr">
      <svg aria-hidden viewBox="0 0 156 113.634" fill="none" className="h-[1.33em] w-auto">
        <g strokeWidth="16.4" strokeLinecap="round" strokeLinejoin="round">
          <path
            className={outer}
            d="M72.25 11.82H55.83a45.98 45.98 0 0 0 0 91.96h44.34a45.98 45.98 0 0 0 45.98-45.98V43.02"
          />
          <path
            className="stroke-blue"
            d="M85.39 39.74H55.83a18.06 18.06 0 0 0 0 36.13h44.34a18.06 18.06 0 0 0 18.06-18.07v-6.57"
          />
        </g>
        <circle
          cx="114.95"
          cy="13.47"
          r={on === 'navy' ? 12.15 : 10}
          className={cx('fill-lime', on === 'white' && 'stroke-navy')}
          strokeWidth="4"
        />
      </svg>
      <span className={cx('font-bold', on === 'navy' ? 'text-white' : 'text-navy')}>
        {t('name')}
        {tagline && (
          <span className="block pt-1 text-[0.4em] font-medium text-mist">{t('slogan')}</span>
        )}
      </span>
    </span>
  );
}
