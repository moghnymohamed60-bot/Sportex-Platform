import type { useTranslations } from 'next-intl';
import { clubDay, shortDay } from './format';
import { addDays } from './time';

/** "5 min ago", "Yesterday", or the day for older things. `now` is the club's clock. */
export function ago(t: ReturnType<typeof useTranslations<never>>, now: string, at: string) {
  const minutes = Math.floor((Date.parse(now) - Date.parse(at)) / 60_000);
  if (minutes < 1) return t('time.now');
  if (minutes < 60) return t('time.minutes', { count: minutes });
  const today = clubDay(now);
  const day = clubDay(at);
  if (day === today) return t('time.hours', { count: Math.floor(minutes / 60) });
  if (day === addDays(today, -1)) return t('time.yesterday');
  const days = Math.floor(minutes / 1440);
  return days < 7 ? t('time.days', { count: Math.max(2, days) }) : shortDay(at);
}
