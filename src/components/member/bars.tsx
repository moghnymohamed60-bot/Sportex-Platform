import { cx } from '@/lib/cx';

interface Bar {
  key: string;
  /** Under the bar. */
  label: string;
  /** On top of the bar. */
  value: string;
  size: number;
  /** The whole sentence, for the tooltip and for screen readers. */
  text: string;
  strong?: boolean;
}

/** Bars of one kind. Every bar carries its value, so no axis is needed. */
export function Bars({
  items,
  max,
  line,
}: {
  items: Bar[];
  max: number;
  line?: { size: number; label: string };
}) {
  const height = (size: number) => `${max ? Math.max(1, (size / max) * 100) : 1}%`;
  return (
    <div>
      {line && (
        <p className="mb-2 flex items-center gap-2 text-xs text-steel">
          <span aria-hidden className="w-6 border-t-2 border-dashed border-navy" />
          {line.label}
        </p>
      )}
      <ul className="relative flex h-48 gap-2 border-b border-border pt-6 sm:gap-4">
        {items.map((item) => (
          <li
            key={item.key}
            title={item.text}
            className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
          >
            <span className="sr-only">{item.text}</span>
            <span aria-hidden className="pb-1 text-xs font-bold">
              {item.value}
            </span>
            <span
              aria-hidden
              className={cx(
                'w-full max-w-9 rounded-t group-hover:bg-ink',
                item.strong === false ? 'bg-blue/60' : 'bg-blue',
              )}
              style={{ height: height(item.size) }}
            />
          </li>
        ))}
        {line && (
          <li
            aria-hidden
            className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-navy"
            // The values stand in the 24 px above the plot.
            style={{ bottom: `calc((100% - 24px) * ${max ? line.size / max : 0})` }}
          />
        )}
      </ul>
      <div aria-hidden className="mt-2 flex gap-2 sm:gap-4">
        {items.map((item) => (
          <span key={item.key} className="min-w-0 flex-1 truncate text-center text-xs text-steel">
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
