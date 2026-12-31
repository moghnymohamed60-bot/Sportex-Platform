import { getTranslations } from 'next-intl/server';
import { ChoosePlayer, InjuryForm } from '@/components/coach/injury-form';
import { Card, Empty, Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('coach.injury.heading');

export default async function InjuryPage({ searchParams }: PageProps<'/coach/injury'>) {
  const actor = await requireRole('COACH');
  const id = idOf((await searchParams).player);
  const { players } = services();
  const t = await getTranslations();
  const { teams } = await players.list(actor);
  const lists = await Promise.all(teams.map((team) => players.list(actor, team.id)));
  const all = lists.flatMap(({ team, players: rows }) =>
    rows.map((player) => ({ ...player, team: team?.name })),
  );
  const held = all.filter(({ status }) => status === 'MEDICAL_HOLD');
  const form = id ? await orNotFound(players.injuryForm(actor, id)) : null;
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        here={t('coach.nav.injury')}
        title={t('coach.injury.heading')}
        subtitle={t('coach.injury.subtitle')}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card title={t('coach.injury.details')}>
          {all.length ? (
            <div className="space-y-6">
              <ChoosePlayer
                current={id}
                players={all
                  .filter((player) => player.status === 'CLEARED' || player.id === id)
                  .map((player) => ({
                    id: player.id,
                    label: f.dots(
                      player.shirtNo === null ? player.name : `${player.name} #${player.shirtNo}`,
                      teams.length > 1 && player.team,
                    ),
                  }))}
              />
              {form &&
                (form.status === 'MEDICAL_HOLD' ? (
                  <Notice tone="red">
                    <strong>{t('coach.injury.already', { name: form.player.name })}.</strong>{' '}
                    {t('coach.injury.alreadyText')}
                  </Notice>
                ) : form.doctor ? (
                  <InjuryForm key={form.player.id} {...form} />
                ) : (
                  <Notice tone="amber">{t('coach.injury.noDoctor')}</Notice>
                ))}
            </div>
          ) : (
            <Empty icon="users" title={t('coach.noTeam')} text={t('coach.noTeamText')} />
          )}
        </Card>
        <div className="space-y-5">
          <Card title={t('coach.injury.next')}>
            <ol className="space-y-4 text-sm">
              {(['step1', 'step2', 'step3'] as const).map((key, index) => (
                <li key={key} className="flex items-start gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-blue text-xs font-bold text-white">
                    {index + 1}
                  </span>
                  <span className="pt-1">{t(`coach.injury.${key}`)}</span>
                </li>
              ))}
            </ol>
            <p className="mt-5 text-sm text-steel">{t('coach.injury.decide')}</p>
          </Card>
          {held.length > 0 && (
            <Card title={t('coach.injury.held')} note={t('coach.injury.heldNote')}>
              <ul className="space-y-2 text-sm font-semibold">
                {held.map(({ id: key, name }) => (
                  <li key={key}>{name}</li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
