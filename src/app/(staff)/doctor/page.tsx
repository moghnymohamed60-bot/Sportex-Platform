import { getTranslations } from 'next-intl/server';
import { CaseTable } from '@/components/doctor/parts';
import { Card, Empty, PageHead, Stat } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('doctor.home.title');

export default async function DoctorDeskPage() {
  const actor = await requireRole('DOCTOR');
  const [t, desk] = await Promise.all([getTranslations(), services().doctor.desk(actor)]);
  const { counts, queue } = desk;
  return (
    <>
      <PageHead
        trail={[{ label: t('staff.desk.trail'), href: '/doctor' }]}
        title={t('doctor.home.title')}
        subtitle={f.dots(desk.doctor.fullName, f.longDay(desk.now))}
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          href="/doctor/inbox"
          icon="bell"
          label={t('staff.desk.newReports')}
          value={counts.newReports}
          hint={t('staff.desk.newReportsHint')}
        />
        <Stat
          href="/doctor/cases"
          icon="clipboard"
          label={t('staff.desk.openCases')}
          value={counts.openCases}
          hint={t('staff.desk.openCasesHint')}
        />
        <Stat
          icon="pulse"
          tone={counts.onHold ? 'red' : 'lime'}
          label={t('doctor.home.awaiting')}
          value={counts.onHold}
          hint={t('doctor.home.awaitingHint')}
        />
        <Stat
          href="/doctor/reports"
          icon="file"
          label={t('doctor.home.reports')}
          value={counts.reportsThisMonth}
          hint={t('doctor.home.reportsHint')}
        />
      </div>
      <Card title={t('doctor.home.queue')} note={t('staff.desk.queueNote')}>
        {queue.length ? (
          <CaseTable label={t('doctor.home.queue')} items={queue} />
        ) : (
          <Empty icon="check" title={t('staff.desk.nothing')} text={t('staff.desk.nothingText')} />
        )}
      </Card>
    </>
  );
}
