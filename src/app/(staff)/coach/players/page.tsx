import { getTranslations } from 'next-intl/server';
import { Clearance, CoachTeams, NoTeam } from '@/components/coach/parts';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead, Table, Tabs } from '@/components/ui/parts';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { clearanceStatuses } from '@/shared';

export const generateMetadata = titled('coach.roster.title');

export default async function PlayersPage({ searchParams }: PageProps<'/coach/players'>) {
  const actor = await requireRole('COACH');
  const query = await searchParams;
  const wanted = idOf(query.team);
  const search = one(query.q)?.trim() ?? '';
  const status = clearanceStatuses.find((value) => value === query.status) ?? 'ALL';
  const [t, { players, team, teams }] = await Promise.all([
    getTranslations(),
    services().players.list(actor, wanted),
  ]);
  const text = search.toLowerCase();
  const found = players.filter(
    (player) =>
      (status === 'ALL' || player.status === status) &&
      (player.name.toLowerCase().includes(text) || String(player.shirtNo) === text),
  );
  const link = (change: Record<string, string>) => {
    const params = new URLSearchParams({
      ...(wanted && { team: wanted }),
      ...(search && { q: search }),
      ...change,
    });
    return `/coach/players?${params}`;
  };
  const percent = (value: number | null) => (value === null ? t('dashboard.none') : `${value}%`);
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        title={t('coach.roster.title')}
        subtitle={team && t('coach.roster.subtitle', { team: team.name, count: players.length })}
      />
      <CoachTeams teams={teams} current={team?.id} base="/coach/players" />
      {!team ? (
        <NoTeam />
      ) : (
        <>
          <form role="search" className="mb-4 flex max-w-lg gap-3">
            {wanted && <input type="hidden" name="team" value={wanted} />}
            {status !== 'ALL' && <input type="hidden" name="status" value={status} />}
            <input
              type="search"
              name="q"
              defaultValue={search}
              aria-label={t('coach.roster.search')}
              placeholder={t('coach.roster.search')}
              className="min-h-11 min-w-0 grow rounded-lg border border-border bg-white px-4"
            />
            <Button type="submit" variant="outline">
              {t('coach.roster.find')}
            </Button>
          </form>
          <Tabs
            label={t('coach.roster.clearance')}
            current={status}
            items={(['ALL', ...clearanceStatuses] as const).map((key) => ({
              key,
              href: link(key === 'ALL' ? {} : { status: key }),
              label: t(`coach.roster.${key}`, {
                count:
                  key === 'ALL'
                    ? players.length
                    : players.filter((player) => player.status === key).length,
              }),
            }))}
          />
          <Card>
            {found.length ? (
              <Table
                label={t('coach.roster.title')}
                head={[
                  '#',
                  ...(
                    [
                      ...(['player', 'position', 'age', 'matches', 'points'] as const),
                      ...(['assists', 'attendance', 'clearance'] as const),
                    ] as const
                  ).map((key) => t(`coach.roster.${key}`)),
                  <span key="edit" className="sr-only">
                    {t('common.edit')}
                  </span>,
                ]}
              >
                {found.map((player) => (
                  <tr key={player.id}>
                    <td>
                      <span className="grid size-8 place-items-center rounded-lg bg-tint text-xs font-bold text-ink">
                        {player.shirtNo ?? t('dashboard.none')}
                      </span>
                    </td>
                    <td className="font-bold">{player.name}</td>
                    <td className="text-steel">{player.position}</td>
                    <td>{player.age}</td>
                    <td>{player.matches}</td>
                    <td>{player.points}</td>
                    <td>{player.assists}</td>
                    <td>{percent(player.attendancePercent)}</td>
                    <td>
                      <Clearance status={player.status} />
                    </td>
                    <td className="text-end">
                      <ButtonLink
                        href={`/coach/players/${player.id}`}
                        variant="outline"
                        aria-label={t('coach.roster.editOne', { name: player.name })}
                      >
                        {t('coach.squad.edit1')}
                      </ButtonLink>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty icon="search" title={t('coach.roster.none')} text={t('coach.roster.noneText')}>
                <ButtonLink
                  href={`/coach/players${wanted ? `?team=${wanted}` : ''}`}
                  variant="outline"
                >
                  {t('coach.roster.clear')}
                </ButtonLink>
              </Empty>
            )}
          </Card>
        </>
      )}
    </>
  );
}
