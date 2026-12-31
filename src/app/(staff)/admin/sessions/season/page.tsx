import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ScheduleTabs } from '@/components/admin/schedule-tabs';
import { SeasonCalendar } from '@/components/admin/season-calendar';
import { SeasonButton, WeeklyCourtButton } from '@/components/admin/season-forms';
import { ActionButton } from '@/components/ui/action';
import { Button, ButtonLink } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Empty, PageHead, Stat, Table, type Tone } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import type { SeasonPlanState } from '@/shared';

export const generateMetadata = titled('admin.sessions.season');

const dots: Record<SeasonPlanState, string> = {
  NONE: 'bg-steel',
  DRAFT: 'bg-amber',
  READY: 'bg-lime-dark',
  PUBLISHED: 'bg-blue',
};
const tones: Record<SeasonPlanState, Tone> = {
  NONE: 'grey',
  DRAFT: 'amber',
  READY: 'lime',
  PUBLISHED: 'blue',
};

export default async function SeasonSchedulePage({
  searchParams,
}: PageProps<'/admin/sessions/season'>) {
  const actor = await requireRole('ADMIN');
  const query = await searchParams;
  const [all, t, page] = await Promise.all([
    getTranslations(),
    getTranslations('admin.season'),
    orNotFound(
      services().seasons.page(actor, {
        season: idOf(query.season),
        sport: idOf(query.sport),
        team: idOf(query.team),
      }),
    ),
  ]);
  const { season, seasons, sport, sports, teams, team, numbers, clashes } = page;
  const head = (
    <>
      <PageHead
        trail={[{ label: all('staff.admin.trail'), href: '/admin' }]}
        title={all('admin.sessions.title')}
        subtitle={
          season
            ? `${season.name}: ${f.date(season.startsOn)} – ${f.date(season.endsOn)}`
            : undefined
        }
      >
        {season && (
          <SeasonButton
            key={season.id}
            season={season}
            locked={teams.some(({ status }) => status === 'PUBLISHED')}
          />
        )}
        <SeasonButton />
      </PageHead>
      <ScheduleTabs current="season" />
    </>
  );
  if (!season) {
    return (
      <>
        {head}
        <Card>
          <Empty icon="calendar" title={t('none')} text={t('noneText')} />
        </Card>
      </>
    );
  }
  const link = (teamId: string, month?: string) =>
    `/admin/sessions/season?${new URLSearchParams({
      season: season.id,
      team: teamId,
      ...(month && { month }),
    })}`;
  const missing = teams.filter(({ coach }) => !coach);
  const checks = [
    { good: true, text: t('dates') },
    {
      good: !missing.length,
      text: missing.length
        ? t('missing', { teams: missing.map(({ name }) => name).join(', ') })
        : t('coaches'),
    },
    ...(clashes.length ? [] : [{ good: true, text: t('noClash') }]),
  ];
  return (
    <>
      {head}
      <Card className="mb-5">
        <form
          key={`${season.id}${sport?.id}`}
          action="/admin/sessions/season"
          className="flex flex-wrap items-end gap-3"
        >
          <Select
            className="min-w-52 max-sm:w-full"
            name="season"
            label={t('season')}
            defaultValue={season.id}
          >
            {seasons.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            className="min-w-52 max-sm:w-full"
            name="sport"
            label={t('sport')}
            defaultValue={sport?.id}
          >
            {sports.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline" size="lg">
            {all('common.show')}
          </Button>
        </form>
        <nav aria-label={t('teams')} className="mt-5">
          {teams.length ? (
            <ul className="flex flex-wrap gap-2">
              {teams.map((row) => (
                <li key={row.id}>
                  <Link
                    href={link(row.id)}
                    aria-current={row.id === team?.id ? 'page' : undefined}
                    className={cx(
                      'flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm',
                      row.id === team?.id
                        ? 'border-blue bg-tint font-bold'
                        : 'border-border bg-white hover:border-blue',
                    )}
                  >
                    <span aria-hidden className={cx('size-2.5 rounded-full', dots[row.status])} />
                    {row.name}
                    <span className="text-xs font-normal text-slate">
                      {t(`status.${row.status}`)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-steel">{t('noTeams')}</p>
          )}
        </nav>
      </Card>
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={t('trainings')} value={numbers.trainings} hint={season.name} />
        <Stat label={t('matches')} value={numbers.matches} hint={season.name} />
        <Stat
          label={t('hours')}
          value={numbers.hours}
          hint={sport ? t('ofSport', { sport: sport.name }) : undefined}
        />
        <Stat
          label={t('clashes')}
          value={clashes.length}
          hint={t(clashes.length ? 'fix' : 'allClear')}
        />
      </div>
      {team && (
        <div className="grid items-start gap-5 lg:grid-cols-[1.8fr_1fr]">
          <div className="min-w-0 space-y-5">
            <Card
              title={t('weekly')}
              note={
                team.coach
                  ? t('weeklyNote', { team: team.name, coach: team.coach })
                  : t('weeklyNoCoach', { team: team.name })
              }
              aside={<Chip tone={tones[team.status]}>{t(`status.${team.status}`)}</Chip>}
            >
              {team.week.length ? (
                <Table
                  label={t('weekly')}
                  head={[
                    t('day'),
                    t('time'),
                    t('session'),
                    t('venue'),
                    <span key="court" className="sr-only">
                      {t('court')}
                    </span>,
                  ]}
                >
                  {team.week.map((row) => (
                    <tr key={row.id} className={row.clash ? 'bg-red-tint' : ''}>
                      <td className="ps-2 font-bold">{f.dayName(row.weekday)}</td>
                      <td>{f.hourRange(row.from, row.to)}</td>
                      <td>
                        <p className="font-semibold">{row.title}</p>
                        <p className="text-xs text-slate">{all(`coach.type.${row.type}`)}</p>
                      </td>
                      <td>
                        <p>{row.place?.name ?? '–'}</p>
                        {row.clash && (
                          <p className="flex items-center gap-1 text-xs font-bold text-red">
                            <Icon name="alert" className="size-4" />
                            {t('clash')}
                          </p>
                        )}
                      </td>
                      <td className="text-end">
                        <WeeklyCourtButton weekly={row} places={page.places} />
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty icon="calendar" title={t('waiting')} text={t('waitingText')} />
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                {team.status === 'READY' && team.planId && (
                  <ActionButton
                    said
                    size="lg"
                    path={`admin/season-plans/${team.planId}/publish`}
                    done={t('published')}
                    confirm={{
                      title: t('publishTitle', { team: team.name }),
                      text: t('publishText'),
                      yes: t('publish'),
                      no: all('common.cancel'),
                    }}
                  >
                    {t('publish')}
                  </ActionButton>
                )}
                {(team.status === 'NONE' || team.status === 'DRAFT') &&
                  (team.coach ? (
                    <ActionButton
                      size="lg"
                      path="admin/season-plans/remind"
                      body={{ teamId: team.id, seasonId: season.id }}
                      done={t('reminded')}
                    >
                      {t('remind')}
                    </ActionButton>
                  ) : (
                    <ButtonLink size="lg" href={`/admin/players/${team.id}`}>
                      {t('assign')}
                    </ButtonLink>
                  ))}
              </div>
            </Card>
            <SeasonCalendar
              season={season}
              days={page.calendar}
              month={one(query.month)}
              today={page.today}
              link={(month) => link(team.id, month)}
            />
          </div>
          <Card title={t('attention')}>
            <ul className="space-y-4 text-sm">
              {clashes.map((clash, index) => (
                <li key={index} className="flex gap-3">
                  <Icon name="alert" className="size-5 shrink-0 text-red" />
                  <div>
                    <p className="font-bold">
                      {t(clash.kind === 'PLACE' ? 'hall' : 'twice', { name: clash.name })}
                    </p>
                    <p className="text-steel">
                      {t('clashLine', {
                        day: f.dayName(clash.weekday),
                        from: f.hour(clash.from),
                        to: f.hour(clash.to),
                        first: clash.rows[0]?.team.name ?? '',
                        second: clash.rows[1]?.team.name ?? '',
                      })}
                    </p>
                  </div>
                </li>
              ))}
              {checks.map(({ good, text }) => (
                <li key={text} className="flex gap-3">
                  <Icon
                    name={good ? 'check' : 'alert'}
                    className={cx('size-5 shrink-0', good ? 'text-lime-dark' : 'text-amber')}
                  />
                  <p className={good ? '' : 'font-bold'}>{text}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
