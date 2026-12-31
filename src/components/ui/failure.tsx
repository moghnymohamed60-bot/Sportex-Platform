'use client';
import { useTranslations } from 'next-intl';
import { ApiError } from '@/lib/api';
import { Notice } from './parts';

/** The text for an error. The words live in the i18n file, so they can be translated. */
export function useErrorText() {
  const t = useTranslations('errors');
  return (error: unknown, overrides: Partial<Record<string, string>> = {}) => {
    const code = error instanceof ApiError ? error.code : 'INTERNAL';
    return overrides[code] ?? t(t.has(code) ? code : 'INTERNAL');
  };
}

/** Why something did not work. `overrides` has better words for this place. */
export function Failure({
  error,
  overrides,
  said,
}: {
  error: unknown;
  overrides?: Partial<Record<string, string>>;
  /** The server knows what is in the way, such as the team that has the hall. */
  said?: boolean;
}) {
  const text = useErrorText();
  return (
    <div role="alert">
      {Boolean(error) && (
        <Notice tone="red">
          {said && error instanceof ApiError && error.code === 'CONFLICT'
            ? error.message
            : text(error, overrides)}
        </Notice>
      )}
    </div>
  );
}
