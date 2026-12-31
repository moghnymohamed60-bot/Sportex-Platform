import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Card, Chip, TimeTile, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import type { Session } from '@/shared';

export const sessionTone: Record<Session['type'], Tone> = {
  COURT: 'blue',
  GYM: 'navy',
  MATCH: 'lime',
  REST: 'grey',
};
type T = ReturnType<typeof useTranslations<never>>;
export const sessionTitle = (t: T, session: Session) =>
  session.match ? t('session.versus', { opponent: session.match.opponent }) : session.title;
export const drillLine = ({ name, sets }: { name: string; sets?: string }) =>
  sets ? `${name} ${sets}` : name;

/** One session with its time, place and what is trained. */
export function SessionCard({ session, children }: { session: Session; children?: ReactNode }) {
  const t = useTranslations();
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-4">
        <TimeTile at={session.startsAt} tone={session.type === 'GYM' ? 'navy' : 'blue'} />
        <div className="min-w-0 grow basis-52">
          <Chip tone={sessionTone[session.type]}>{t(`session.${session.type}`)}</Chip>
          <p className="mt-1 text-lg leading-snug font-bold">{sessionTitle(t, session)}</p>
          <p className="text-sm text-ink">
            {f.dots(f.timeRange(session.startsAt, session.endsAt), session.location)}
          </p>
          {session.summary && <p className="text-sm text-steel">{session.summary}</p>}
          {session.note && (
            <p className="mt-1 text-sm font-semibold">
              {t('session.note', { note: session.note })}
            </p>
          )}
        </div>
        {children}
      </div>
    </Card>
  );
}
