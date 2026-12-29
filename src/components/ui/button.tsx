import Link from 'next/link';
import type { ComponentProps } from 'react';
import { cx } from '@/lib/cx';

export type Variant =
  'primary' | 'outline' | 'soft' | 'navy' | 'danger' | 'danger-outline' | 'quiet';
export type Size = 'md' | 'lg' | 'cta';

const variants: Record<Variant, string> = {
  primary: 'bg-blue text-white hover:bg-ink active:bg-ink disabled:bg-steel',
  outline:
    'border border-blue bg-white text-ink hover:bg-tint disabled:border-border disabled:text-steel',
  soft: 'bg-tint text-ink hover:bg-border disabled:text-steel',
  navy: 'bg-navy text-white hover:bg-navy-soft disabled:bg-steel',
  danger: 'bg-red text-white hover:brightness-90 disabled:bg-steel',
  'danger-outline': 'border border-red bg-white text-red hover:bg-red-tint disabled:opacity-60',
  quiet: 'text-ink underline-offset-4 hover:underline disabled:text-steel',
};
const sizes: Record<Size, string> = {
  md: 'min-h-11 rounded-lg px-5 text-sm',
  lg: 'min-h-12 rounded-[10px] px-6 text-base',
  /** The one main action of a form: a lime line under the blue. */
  cta: 'min-h-14 rounded-xl px-6 text-lg shadow-[inset_0_-4px_0_var(--color-lime)] disabled:shadow-none',
};
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', className?: string) =>
  cx(
    'inline-flex items-center justify-center gap-2 py-2 text-center font-bold transition-colors disabled:cursor-not-allowed',
    variants[variant],
    sizes[size],
    className,
  );

interface Look {
  variant?: Variant;
  size?: Size;
}
export interface ButtonProps extends ComponentProps<'button'>, Look {
  /** The action is running. A second press does nothing. */
  busy?: boolean;
}
export function Button({ variant, size, busy, className, children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      aria-busy={busy || undefined}
      className={buttonClass(variant, size, className)}
    >
      {busy && (
        <span
          aria-hidden
          className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  );
}
export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & Look) {
  return <Link {...props} className={buttonClass(variant, size, className)} />;
}
