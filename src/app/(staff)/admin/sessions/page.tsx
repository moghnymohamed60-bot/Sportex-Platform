import { getTranslations } from 'next-intl/server';
import { ScheduleTabs } from '@/components/admin/schedule-tabs';
import { Button, ButtonLink } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { Card, Chip, Empty, PageHead, Table, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import { addDays, type AdminSession, adminWeekQuerySchema } from '@/shared';

export const generateMetadata = titled('admin.sessions.title');

const tones: Record<AdminSession['state'], Tone> = {
  UPCOMING: 'blue',
  NOW: 'lime',
  DONE: 'grey',
  CANCELLED: 'red',
};

export default async function SessionsPage({ searchParams }: PageProps<'/admin/sessions'>) {
  const actor = await requireRole('ADMIN');
  const query = await searchParams;
  const [all, t, page] = await Promise.all([
    getTranslations(),
    getTranslations('admin.sessions'),
    orNotFound(
      services().schedule.week(actor, {
        day: adminWeekQuerySchema.shape.day.safeParse(one(query.day)).data,
        sport: idOf(query.sport),
      }),
    ),
  ]);
  const { from, sport, sports, sessions, today } = page;
  const link = (day: string) =>
    `/admin/sessions?${new URLSearchParams({ day, ...(sport && { sport }) })}`;
  return (
    <>
      <PageHead
        trail={[{ label: all('staff.admin.trail'), href: '/admin' }]}
        title={t('title')}
        subtitle={t('subtitle')}
      />
      <ScheduleTabs current="week" />
      <Card
        title={t('weekOf', { from: f.shortDay(from), to: f.shortDay(addDays(from, 6)) })}
        aside={
          <div className="flex flex-wrap gap-2">
            <ButtonLink variant="outline" href={link(addDays(from, -7))}>
              {t('previous')}
            </ButtonLink>
            <ButtonLink variant="outline" href={link(today)}>
              {t('now')}
            </ButtonLink>
            <ButtonLink variant="outline" href={link(addDays(from, 7))}>
              {t('next')}
            </ButtonLink>
          </div>
        }
      >
        <form
          key={`${from}${sport}`}
          action="/admin/sessions"
          className="mb-5 flex flex-wrap items-end gap-3"
        >
          <input type="hidden" name="day" value={from} />
          <Select
            className="min-w-52 max-sm:grow"
            name="sport"
            label={t('sport')}
            defaultValue={sport ?? ''}
          >
            <option value="">{t('allSports')}</option>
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
        {sessions.length ? (
          <Table
            label={t('week')}
            head={[
              t('session'),
              t('when'),
              t('place'),
              t('attendance'),
              t('result'),
              <span key="change" className="sr-only">
                {t('change')}
              </span>,
            ]}
          >
            {sessions.map((row) => (
              <tr key={row.id}>
                <td className="max-w-72">
                  <p className="font-bold">{row.team.name}</p>
                  <p className="text-xs text-steel">
                    {row.match ? t('versus', { opponent: row.match.opponent }) : row.title}
                  </p>
                </td>
                <td>
                  <p>{f.shortDay(row.startsAt)}</p>
                  <p className="text-xs text-steel">{f.timeRange(row.startsAt, row.endsAt)}</p>
                </td>
                <td>{row.place ?? t('noPlace')}</td>
                <td>
                  {row.attendance ? (
                    <Chip tone="lime">{t('attended', row.attendance)}</Chip>
                  ) : (
                    <Chip tone={row.state === 'DONE' ? 'amber' : tones[row.state]}>
                      {row.state === 'DONE' ? t('notTaken') : t(`state.${row.state}`)}
                    </Chip>
                  )}
                </td>
                <td className="font-bold">
                  {row.match && row.match.scoreFor !== null && row.match.scoreAgainst !== null
                    ? t('score', { own: row.match.scoreFor, other: row.match.scoreAgainst })
                    : '–'}
                </td>
                <td className="text-end">
                  {row.state === 'UPCOMING' && (
                    <ButtonLink
                      variant="outline"
                      href={`/admin/sessions/${row.id}`}
                      aria-label={t('changeOne', { title: `${row.team.name}, ${row.title}` })}
                    >
                      {t('change')}
                    </ButtonLink>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty icon="calendar" title={t('none')} text={t('noneText')} />
        )}
      </Card>
    </>
  );
}
