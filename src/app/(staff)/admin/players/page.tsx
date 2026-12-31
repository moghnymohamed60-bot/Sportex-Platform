import { getTranslations } from 'next-intl/server';
import { Pager } from '@/components/admin/pager';
import { Review } from '@/components/admin/review';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, PageHead, Table, Tabs } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { Actor } from '@/server/auth/actor';

export const generateMetadata = titled('staff.players.title');

const answers = ['PENDING', 'APPROVED', 'REJECTED'] as const;
type Answer = (typeof answers)[number];

export default async function PlayersPage({ searchParams }: PageProps<'/admin/players'>) {
  const actor = await requireRole('ADMIN');
  const query = await searchParams;
  const tab = one(query.tab);
  const current = tab === 'teams' ? 'teams' : (answers.find((key) => key === tab) ?? 'PENDING');
  const t = await getTranslations();
  return (
    <>
      <PageHead
        trail={[{ label: t('staff.admin.trail'), href: '/admin' }]}
        title={t('staff.players.title')}
        subtitle={t('staff.players.subtitle')}
      />
      <Tabs
        label={t('staff.review.views')}
        current={current}
        items={[
          ...answers.map((key) => ({
            key,
            label: t(`staff.players.${key}`),
            href: `/admin/players?tab=${key}`,
          })),
          { key: 'teams', label: t('admin.teams.tab'), href: '/admin/players?tab=teams' },
        ]}
      />
      {current === 'teams' ? (
        <Teams actor={actor} />
      ) : (
        <Requests actor={actor} status={current} cursor={idOf(query.cursor)} />
      )}
    </>
  );
}

async function Requests({
  actor,
  status,
  cursor,
}: {
  actor: Actor;
  status: Answer;
  cursor?: string;
}) {
  const [t, { items, next }] = await Promise.all([
    getTranslations('staff'),
    services().sports.reviews(actor, { status, cursor, limit: 20 }),
  ]);
  const waiting = status === 'PENDING';
  return (
    <Card>
      {items.length ? (
        <Table
          label={t(`players.${status}`)}
          head={[
            t('players.player'),
            t('players.team'),
            t('players.places'),
            t('players.requested'),
            t(waiting ? 'review.answer' : 'review.reason'),
          ]}
        >
          {items.map((row) => {
            const full = row.players >= row.capacity;
            return (
              <tr key={row.id}>
                <td>
                  <p className="font-bold">{row.member.fullName}</p>
                  <p className="text-xs text-steel">
                    {t('players.member', { number: row.member.memberNo, age: row.age })}
                  </p>
                </td>
                <td>
                  <p>
                    {row.sport.name} {row.team.name}
                  </p>
                  {row.outsideAgeGroup && <Chip tone="amber">{t('players.outsideAge')}</Chip>}
                </td>
                <td>
                  <Chip tone={full ? 'red' : 'blue'}>
                    {t('players.placesOf', { taken: row.players, capacity: row.capacity })}
                  </Chip>
                </td>
                <td>
                  <p>{f.shortDay(row.requestedAt)}</p>
                  <p className="text-xs text-steel">{row.requestedBy}</p>
                </td>
                <td>
                  {waiting ? (
                    <Review
                      path={`admin/registrations/${row.id}/review`}
                      name={row.member.fullName}
                      approved={t('players.approved')}
                      refused={t('players.refused')}
                    />
                  ) : (
                    (row.note ?? '–')
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      ) : (
        <Empty icon="users" title={t(`players.no.${status}`)} />
      )}
      <Pager base={`/admin/players?tab=${status}`} next={next} cursor={cursor} />
    </Card>
  );
}

async function Teams({ actor }: { actor: Actor }) {
  const [t, { teams }] = await Promise.all([
    getTranslations('admin.teams'),
    services().teams.list(actor),
  ]);
  return (
    <Card title={t('tab')}>
      {teams.length ? (
        <Table
          label={t('tab')}
          head={[
            t('team'),
            t('coach'),
            t('players'),
            t('training'),
            t('hold'),
            <span key="open" className="sr-only">
              {t('open')}
            </span>,
          ]}
        >
          {/* Teams that already play come first. */}
          {[...teams.filter(({ coach }) => coach), ...teams.filter(({ coach }) => !coach)].map(
            (team) => (
              <tr key={team.id}>
                <td className="font-bold">{team.name}</td>
                <td>{team.coach?.name ?? <Chip tone="amber">{t('noCoach')}</Chip>}</td>
                <td>{t('of', { count: team.players, capacity: team.capacity })}</td>
                <td>
                  {team.trainingDays.map((day) => f.dayName(day).slice(0, 3)).join(', ') || '–'}
                </td>
                <td>{team.onHold ? <Chip tone="red">{team.onHold}</Chip> : 0}</td>
                <td className="text-end">
                  <ButtonLink
                    href={`/admin/players/${team.id}`}
                    variant="outline"
                    aria-label={t('openOne', { name: team.name })}
                  >
                    {t('open')}
                  </ButtonLink>
                </td>
              </tr>
            ),
          )}
        </Table>
      ) : (
        <Empty icon="users" title={t('noTeams')} />
      )}
    </Card>
  );
}
