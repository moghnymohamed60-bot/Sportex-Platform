import { getTranslations } from 'next-intl/server';
import { AdjustForm } from '@/components/admin/adjust-form';
import { ActionButton } from '@/components/ui/action';
import { Card, Chip, Facts, Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('admin.adjust.title');

export default async function AdjustSessionPage({ params }: PageProps<'/admin/sessions/[id]'>) {
  const actor = await requireRole('ADMIN');
  const { id } = await params;
  const [all, t, page] = await Promise.all([
    getTranslations(),
    getTranslations('admin.adjust'),
    orNotFound(services().schedule.session(actor, id)),
  ]);
  const { session, coach } = page;
  const day = f.fullDay(session.startsAt);
  return (
    <>
      <PageHead
        trail={[
          { label: all('staff.admin.trail'), href: '/admin' },
          {
            label: all('admin.nav.sessions'),
            href: `/admin/sessions?day=${f.clubDay(session.startsAt)}`,
          },
        ]}
        here={t('here')}
        title={session.title}
        subtitle={session.team.name}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
        {session.state === 'UPCOMING' ? (
          <AdjustForm page={page} />
        ) : (
          <Notice tone="amber">{t('closed')}</Notice>
        )}
        <Card
          title={t('details')}
          aside={
            <Chip tone={session.state === 'CANCELLED' ? 'red' : 'blue'}>
              {all(`admin.sessions.state.${session.state}`)}
            </Chip>
          }
        >
          <Facts
            items={[
              [t('team'), session.team.name],
              [t('day'), day],
              [t('when'), f.timeRange(session.startsAt, session.endsAt)],
              [t('place'), session.place ?? t('none')],
              [t('coach'), coach],
            ]}
          />
          <p className="mt-3 text-xs text-steel">{t('coachNote')}</p>
          {session.state === 'UPCOMING' && (
            <div className="mt-5">
              <ActionButton
                said
                size="lg"
                className="w-full"
                variant="danger-outline"
                path={`admin/sessions/${session.id}/cancel`}
                then={`/admin/sessions?day=${f.clubDay(session.startsAt)}`}
                done={t('cancelled')}
                confirm={{
                  title: t('cancelTitle', { title: session.title }),
                  text: t('cancelText', { day }),
                  yes: t('cancelYes'),
                  no: t('back'),
                }}
              >
                {t('cancel')}
              </ActionButton>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
