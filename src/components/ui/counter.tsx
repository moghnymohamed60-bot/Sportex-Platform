'use client';
import { cx } from '@/lib/cx';

/** A number that can be typed, or changed one by one. */
export function Counter({
  label,
  hideLabel,
  value,
  onChange,
  max = 200,
  less,
  more,
  invalid,
}: {
  label: string;
  hideLabel?: boolean;
  value: number;
  onChange: (value: number) => void;
  max?: number;
  less: string;
  more: string;
  invalid?: boolean;
}) {
  const set = (next: number) => onChange(Math.min(max, Math.max(0, Math.round(next) || 0)));
  const button = 'grid h-11 w-11 shrink-0 place-items-center text-xl font-bold disabled:opacity-60';
  return (
    <div>
      {!hideLabel && (
        <p aria-hidden className="mb-1.5 text-sm font-semibold">
          {label}
        </p>
      )}
      <div
        role="group"
        aria-label={label}
        className={cx(
          'flex w-40 max-w-full overflow-hidden rounded-lg border bg-white',
          invalid ? 'border-red' : 'border-border',
        )}
      >
        <button
          type="button"
          aria-label={less}
          disabled={value <= 0}
          onClick={() => set(value - 1)}
          className={cx(button, 'bg-bg text-ink')}
        >
          −
        </button>
        <input
          inputMode="numeric"
          aria-label={label}
          aria-invalid={invalid || undefined}
          value={value}
          onFocus={(event) => event.target.select()}
          onChange={(event) => set(Number(event.target.value.replace(/\D/g, '')))}
          className="h-11 w-full min-w-0 text-center text-base font-bold"
        />
        <button
          type="button"
          aria-label={more}
          disabled={value >= max}
          onClick={() => set(value + 1)}
          className={cx(button, 'bg-blue text-white')}
        >
          +
        </button>
      </div>
    </div>
  );
}
