import { getTranslations } from 'next-intl/server';
import { MoveButton, TeamButton } from '@/components/admin/team-forms';
import { ActionButton } from '@/components/ui/action';
import { Card, Chip, Empty, Facts, PageHead, Table } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('admin.teams.team');

export default async function AdminTeamPage({ params }: PageProps<'/admin/players/[id]'>) {
  const actor = await requireRole('ADMIN');
  const { id } = await params;
  const { teams } = services();
  const [all, { team, players, next, others }, { coaches }] = await Promise.all([
    getTranslations(),
    orNotFound(teams.team(actor, id)),
    teams.list(actor),
  ]);
  const t = await getTranslations('admin.teams');
  const name = team.name;
  return (
    <>
      <PageHead
        trail={[
          { label: all('staff.admin.trail'), href: '/admin' },
          { label: all('admin.nav.players'), href: '/admin/players?tab=teams' },
        ]}
        title={name}
        subtitle={
          team.bornFrom && team.bornTo
            ? t('born', { from: team.bornFrom, to: team.bornTo })
            : undefined
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
        <Card title={t('roster')}>
          {players.length ? (
            <Table
              label={t('roster')}
              head={[
                all('staff.players.player'),
                t('id'),
                t('age'),
                t('state'),
                <span key="move" className="sr-only">
                  {t('move')}
                </span>,
              ]}
            >
              {players.map((player) => (
                <tr key={player.id}>
                  <td className="font-bold">
                    {f.dots(player.shirtNo && `#${player.shirtNo}`, player.name)}
                  </td>
                  <td>{player.memberNo}</td>
                  <td>{player.age}</td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      <Chip tone={player.onHold ? 'red' : 'blue'}>
                        {t(player.onHold ? 'hold' : 'cleared')}
                      </Chip>
                      {player.outsideAge && <Chip tone="amber">{t('older')}</Chip>}
                    </span>
                  </td>
                  <td>
                    <div className="flex justify-end gap-2">
                      {next && player.outsideAge && (
                        <ActionButton
                          said
                          path={`admin/players/${player.id}/move`}
                          body={{ teamId: next.id }}
                          done={t('moved')}
                          confirm={{
                            title: t('promoteTitle', { name: player.name, team: next.name }),
                            text: t('promoteText', { name: player.name, from: name }),
                            yes: t('promote', { team: next.name }),
                            no: all('common.cancel'),
                          }}
                        >
                          {t('promote', { team: next.name })}
                        </ActionButton>
                      )}
                      <MoveButton player={player} teams={others} />
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty icon="users" title={t('none')} />
          )}
        </Card>
        <Card title={t('info')}>
          <Facts
            items={[
              [t('coach'), team.coach?.name ?? t('noCoach')],
              [t('players'), t('of', { count: team.players, capacity: team.capacity })],
              [
                t('training'),
                team.trainingDays.map((day) => f.dayName(day).slice(0, 3)).join(', ') ||
                  t('noTraining'),
              ],
              [t('place'), team.place],
              [t('hold'), team.onHold],
            ]}
          />
          <div className="mt-5">
            <TeamButton team={team} coaches={coaches} />
          </div>
          {!others.length && <p className="mt-3 text-xs text-steel">{t('noOthers')}</p>}
        </Card>
      </div>
    </>
  );
}
