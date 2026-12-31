import { getTranslations } from 'next-intl/server';
import { AnalyticsForm } from '@/components/coach/analytics-form';
import { Clearance } from '@/components/coach/parts';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead, Stat } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('coach.player.analytics');

export default async function PlayerPage({ params }: PageProps<'/coach/players/[id]'>) {
  const actor = await requireRole('COACH');
  const { id } = await params;
  const { players } = services();
  const player = await orNotFound(players.get(actor, id));
  const [t, list] = await Promise.all([getTranslations(), players.list(actor, player.team.id)]);
  const row = list.players.find((entry) => entry.id === player.id);
  const { health, lastComment } = player;
  const back = `/coach/players?team=${player.team.id}`;
  const percent = (value: number | null) => (value === null ? t('dashboard.none') : `${value}%`);
  const name = f.firstName(player.name);
  return (
    <>
      <PageHead
        trail={[
          { label: t('coach.role'), href: '/coach' },
          { label: t('coach.roster.title'), href: back },
        ]}
        here={player.name}
        title={f.dots(player.name, player.shirtNo !== null && `#${player.shirtNo}`)}
        subtitle={f.dots(
          player.position,
          row && t('coach.player.age', { age: row.age }),
          player.team.name,
        )}
      >
        <ButtonLink href={back} variant="outline">
          ‹ {t('coach.player.back2')}
        </ButtonLink>
      </PageHead>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon="ball" label={t('coach.player.points')} value={row?.points ?? 0} />
        <Stat icon="users" label={t('coach.player.assists')} value={row?.assists ?? 0} />
        <Stat
          icon="check"
          label={t('coach.player.attendance')}
          value={percent(player.attendancePercent)}
        />
        <Stat icon="star" label={t('coach.player.rating')} value={percent(player.averageRating)} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[2.2fr_1fr]">
        {player.rateable.length ? (
          <AnalyticsForm player={{ id: player.id, name: player.name }} rateable={player.rateable} />
        ) : (
          <Card>
            <Empty icon="chart" title={t('coach.player.none')} />
          </Card>
        )}
        <div className="space-y-5">
          <Card title={t('coach.player.health')} aside={<Clearance status={health.status} />}>
            <p className="text-sm text-steel">
              {health.status === 'MEDICAL_HOLD' && health.since
                ? health.doctor
                  ? t('coach.player.holdText', {
                      doctor: health.doctor,
                      date: f.dayMonth(health.since),
                      name,
                    })
                  : t('coach.player.holdPlain', { date: f.dayMonth(health.since), name })
                : health.since
                  ? t('coach.player.lastCheck', { date: f.date(health.since) })
                  : t('coach.player.noCheck')}
            </p>
            {/* The doctor already knows about a player on hold. */}
            {health.status === 'CLEARED' && (
              <ButtonLink
                href={`/coach/injury?player=${player.id}`}
                variant="danger-outline"
                className="mt-4 w-full"
              >
                {t('coach.player.report')}
              </ButtonLink>
            )}
          </Card>
          {lastComment && (
            <Card title={t('coach.player.feedback')} note={f.shortDay(lastComment.createdAt)}>
              <p className="text-sm">{lastComment.body}</p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
