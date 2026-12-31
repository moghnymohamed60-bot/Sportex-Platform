import { getTranslations } from 'next-intl/server';
import { SessionForm } from '@/components/coach/session-form';
import { SessionCard } from '@/components/member/session';
import { ActionButton } from '@/components/ui/action';
import { Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('coach.add.changeTitle');

export default async function EditSessionPage({ params }: PageProps<'/coach/plan/[id]'>) {
  const actor = await requireRole('COACH');
  const { id } = await params;
  const { plans, players } = services();
  const { session, team, today, facilityId, open } = await orNotFound(plans.session(actor, id));
  const [t, roster, places] = await Promise.all([
    getTranslations(),
    players.list(actor, team.id),
    plans.places(actor, {
      day: f.clubDay(session.startsAt),
      from: f.clock(session.startsAt),
      to: f.clock(session.endsAt),
      except: id,
    }),
  ]);
  const plan = `/coach/plan?team=${team.id}&day=${f.clubDay(session.startsAt)}`;
  return (
    <>
      <PageHead
        trail={[
          { label: t('coach.role'), href: '/coach' },
          { label: t('coach.plan.title'), href: plan },
        ]}
        title={t('coach.add.changeTitle')}
        subtitle={f.dots(team.name, session.title, f.fullDay(session.startsAt))}
      >
        {open && (
          <ActionButton
            method="DELETE"
            path={`coach/sessions/${id}`}
            variant="danger-outline"
            done={t('coach.add.cancelled')}
            then={plan}
            confirm={{
              title: t('coach.add.cancelTitle'),
              text: t('coach.add.cancelText'),
              yes: t('coach.add.cancelYes'),
              no: t('coach.add.cancelNo'),
            }}
          >
            {t('coach.add.cancel')}
          </ActionButton>
        )}
      </PageHead>
      {open ? (
        <SessionForm
          teamId={team.id}
          today={today}
          day={f.clubDay(session.startsAt)}
          opponents={[]}
          players={roster.players.length}
          held={roster.players
            .filter(({ status }) => status === 'MEDICAL_HOLD')
            .map(({ name }) => name)}
          session={session}
          facilityId={facilityId}
          places={places.items}
        />
      ) : (
        <div className="space-y-4">
          <Notice>{t('coach.add.over')}</Notice>
          <SessionCard session={session} />
        </div>
      )}
    </>
  );
}
