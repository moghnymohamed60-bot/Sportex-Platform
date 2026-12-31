import { getTranslations } from 'next-intl/server';
import { SummaryTable } from '@/components/staff/summary-table';
import { ActionButton } from '@/components/ui/action';
import { Button } from '@/components/ui/button';
import { Select, TextField } from '@/components/ui/field';
import { Card, Empty, Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import { injurySummaryQuerySchema } from '@/shared';

export const generateMetadata = titled('doctor.reports.title');

export default async function MedicalReportsPage({ searchParams }: PageProps<'/doctor/reports'>) {
  const actor = await requireRole('DOCTOR');
  const query = await searchParams;
  const day = (value: string | string[] | undefined) =>
    injurySummaryQuerySchema.shape.from.safeParse(one(value)).data;
  const team = idOf(query.team);
  const [t, page] = await Promise.all([
    getTranslations('doctor.reports'),
    orNotFound(
      services().reports.injuries(actor, { from: day(query.from), to: day(query.to), team }),
    ),
  ]);
  const { from, to, rows, teams, sent } = page;
  const period = (start: string, end: string) => `${f.date(start)} – ${f.date(end)}`;
  return (
    <>
      <PageHead
        trail={[{ label: t('trail'), href: '/doctor' }]}
        title={t('title')}
        subtitle={t('subtitle')}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_2fr]">
        <Card title={t('scope')}>
          <form key={`${from}${to}${team}`} action="/doctor/reports" className="space-y-5">
            <TextField
              type="date"
              name="from"
              label={t('from')}
              defaultValue={from}
              max={page.today}
            />
            <TextField type="date" name="to" label={t('to')} defaultValue={to} max={page.today} />
            <Select name="team" label={t('team')} defaultValue={team ?? ''}>
              <option value="">{t('all')}</option>
              {teams.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="outline" className="w-full">
              {t('show')}
            </Button>
          </form>
          <div className="mt-5 space-y-4">
            <Notice>{t('content')}</Notice>
            <ActionButton
              size="lg"
              className="w-full"
              path="doctor/injury-summary"
              body={{ from, to, team }}
              disabled={!rows.length}
              done={t('done')}
              confirm={{
                title: t('sendTitle'),
                text: t('sendText', {
                  period: period(from, to),
                  scope: page.scope ?? t('all'),
                }),
                yes: t('send'),
                no: t('back'),
              }}
            >
              {t('send')}
            </ActionButton>
          </div>
        </Card>
        <div className="min-w-0 space-y-5">
          <Card title={t('preview')} note={period(from, to)}>
            {rows.length ? (
              <SummaryTable label={t('preview')} rows={rows} />
            ) : (
              <Empty icon="users" title={t('noTeams')} />
            )}
          </Card>
          <Card title={t('sent')}>
            {sent.length ? (
              <ul className="divide-y divide-border">
                {sent.map((report) => (
                  <li key={report.id} className="py-3 text-sm first:pt-0 last:pb-0">
                    <p className="font-bold">{report.scope ?? t('all')}</p>
                    <p className="text-xs text-steel">
                      {f.dots(
                        period(report.startsOn, report.endsOn),
                        t('sentBy', { at: f.moment(report.sentAt), name: report.by }),
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="file" title={t('noneSent')} />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
