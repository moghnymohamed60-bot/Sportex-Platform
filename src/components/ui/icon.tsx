import { cx } from '@/lib/cx';
import type { IconName } from './icon-names';

const directional: ReadonlySet<string> = new Set(['back', 'chevron', 'return']);

/** Decorative. Give the control around it a label. Set the size with `className`. */
export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      className={cx('shrink-0', directional.has(name) && 'rtl:-scale-x-100', className)}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <use href={`/icons.svg#${name}`} />
    </svg>
  );
}
