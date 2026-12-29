'use client';
import { useTranslations } from 'next-intl';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Icon } from './icon';

interface FieldProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  /** The label is only read out, because the text above already names the field. */
  hideLabel?: boolean;
}
interface BaseProps {
  id: string;
  className: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}
const look = (error?: string) =>
  cx(
    'min-h-12 w-full rounded-xl border bg-bg px-4 py-2.5 text-base placeholder:text-steel focus-visible:bg-white disabled:opacity-60',
    error ? 'border-red' : 'border-border hover:border-steel',
  );

export function Field({
  label,
  error,
  hint,
  hideLabel,
  className,
  children,
}: FieldProps & { className?: string; children: (base: BaseProps) => ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-semibold'}>
        {label}
      </label>
      {children({
        id,
        className: look(error),
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error || hint ? `${id}-note` : undefined,
      })}
      {(error || hint) && (
        <p
          id={`${id}-note`}
          className={cx(
            'mt-1.5 flex items-start gap-1.5 text-xs',
            error ? 'text-red' : 'text-slate',
          )}
        >
          {error && <Icon name="alert" className="size-4" />}
          <span>{error ?? hint}</span>
        </p>
      )}
    </div>
  );
}

type Control<K extends 'input' | 'textarea' | 'select'> = FieldProps & ComponentProps<K>;
const take = <T extends FieldProps & { className?: string }>({
  label,
  error,
  hint,
  hideLabel,
  className,
  ...rest
}: T) => [{ label, error, hint, hideLabel, className }, rest] as const;

export function TextField(props: Control<'input'>) {
  const [field, rest] = take(props);
  return <Field {...field}>{(base) => <input {...rest} {...base} />}</Field>;
}
export function TextArea(props: Control<'textarea'>) {
  const [field, rest] = take(props);
  return <Field {...field}>{(base) => <textarea rows={4} {...rest} {...base} />}</Field>;
}
export function Select(props: Control<'select'>) {
  const [field, rest] = take(props);
  return <Field {...field}>{(base) => <select {...rest} {...base} />}</Field>;
}
export function PasswordField(props: Control<'input'>) {
  const t = useTranslations('common');
  const [shown, setShown] = useState(false);
  const [field, rest] = take(props);
  return (
    <Field {...field}>
      {(base) => (
        <div className="relative">
          <input
            autoCapitalize="none"
            {...rest}
            {...base}
            type={shown ? 'text' : 'password'}
            className={cx(base.className, 'pe-12')}
          />
          <button
            type="button"
            aria-label={t(shown ? 'hidePassword' : 'showPassword')}
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
            className={cx(
              'absolute inset-y-0 end-0 grid w-12 place-items-center rounded-xl',
              shown ? 'text-ink' : 'text-steel',
            )}
          >
            <Icon name="eye" />
          </button>
        </div>
      )}
    </Field>
  );
}

export function Checkbox({
  label,
  className,
  error,
  ...props
}: ComponentProps<'input'> & { label: ReactNode; error?: string }) {
  return (
    <div className={className}>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          {...props}
          aria-invalid={error ? true : undefined}
          className="size-5 shrink-0 accent-blue"
        />
        <span>{label}</span>
      </label>
      {error && <p className="text-xs text-red">{error}</p>}
    </div>
  );
}

/** One choice out of a few, as cards or chips. */
export function Choices<T extends string>({
  label,
  hideLabel,
  options,
  value,
  onChange,
  columns = 'sm:grid-cols-2',
  error,
}: {
  label: string;
  hideLabel?: boolean;
  options: { value: T; label: ReactNode; text?: ReactNode; disabled?: boolean }[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  columns?: string;
  error?: string;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={hideLabel ? 'sr-only' : 'mb-2 text-sm font-semibold'}>{label}</legend>
      <div className={cx('grid gap-3', columns)}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              'flex min-h-12 items-center gap-3 rounded-xl border bg-white px-4 py-2.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue',
              value === option.value ? 'border-blue bg-tint font-bold' : 'border-border',
              option.disabled && 'opacity-60',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="size-4 shrink-0 accent-blue"
            />
            <span>
              {option.label}
              {option.text && (
                <span className="block text-xs font-normal text-steel">{option.text}</span>
              )}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-red">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** An on or off setting. */
export function Switch({
  label,
  text,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  text?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-2">
      <div>
        <p id={id} className="font-semibold">
          {label}
        </p>
        {text && (
          <p id={`${id}-text`} className="text-xs text-steel">
            {text}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        aria-describedby={text ? `${id}-text` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="-my-2 grid h-11 w-14 shrink-0 place-items-center"
      >
        <span
          className={cx(
            'flex h-7 w-12 items-center rounded-full p-1 transition-colors',
            checked ? 'justify-end bg-blue' : 'justify-start bg-steel',
          )}
        >
          <span className="size-5 rounded-full bg-white" />
        </span>
      </button>
    </div>
  );
}

export function Stepper({
  label,
  text,
  value,
  onChange,
  min = 0,
  max = 99,
  less,
  more,
}: {
  label: string;
  text?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  less: string;
  more: string;
}) {
  const button =
    'grid size-11 place-items-center rounded-lg border border-border bg-white text-xl font-bold text-ink disabled:text-border';
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="font-semibold">{label}</p>
        {text && <p className="text-xs text-steel">{text}</p>}
      </div>
      <div className="flex items-center gap-1" role="group" aria-label={label}>
        <button
          type="button"
          className={button}
          aria-label={less}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <output className="w-10 text-center text-lg font-bold">{value}</output>
        <button
          type="button"
          className={button}
          aria-label={more}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
