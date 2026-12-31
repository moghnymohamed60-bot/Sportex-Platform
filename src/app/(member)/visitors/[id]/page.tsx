import { getTranslations } from 'next-intl/server';
import { VisitChip } from '@/components/visitors/status';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Card, Notice, PageHead } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { stepStates, visitSteps, type StepState } from '@/lib/visit-steps';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('visit.title');

const looks: Record<StepState, string> = {
  done: 'bg-blue text-white',
  now: 'border-2 border-blue bg-tint text-ink',
  later: 'border-2 border-border bg-white text-steel',
  failed: 'bg-red text-white',
  missed: 'bg-bg text-slate',
};

export default async function VisitPage({ params }: PageProps<'/visitors/[id]'>) {
  const actor = await requireRole('MEMBER');
  const visit = await orNotFound(services().visitors.get(actor, (await params).id));
  const t = await getTranslations();
  const states = stepStates(visit);
  const textOf = (step: (typeof visitSteps)[number], state: StepState) => {
    if (step === 'sent') return t('visit.steps.sent.text');
    if (step === 'membership') {
      return visit.invitedBy.memberUntil
        ? t('visit.steps.membership.text', { date: f.date(visit.invitedBy.memberUntil) })
        : t('visit.steps.membership.over');
    }
    const key = `visit.steps.${step}.${state === 'now' && step === 'gate' ? 'later' : state}`;
    return t.has(key) ? t(key) : null;
  };
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('invite.yours'), href: '/visitors' },
        ]}
        title={t('visit.title')}
        subtitle={t('visit.request', { reference: visit.reference })}
      >
        <ButtonLink href="/services" variant="outline">
          ‹ {t('visit.back')}
        </ButtonLink>
      </PageHead>
      <Card className="border-s-8 border-s-blue">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold">{visit.name}</h2>
            {visit.nameAr && (
              <p lang="ar" dir="rtl" className="text-start">
                {visit.nameAr}
              </p>
            )}
            <p className="text-steel">{t('visit.date', { date: f.longDay(visit.visitDate) })}</p>
          </div>
          <VisitChip status={visit.status} />
        </div>
      </Card>
      {visit.status === 'CANCELLED' ? (
        <Card className="mt-5" title={t('visit.cancelledTitle')}>
          <Notice>{t('visit.cancelledText')}</Notice>
        </Card>
      ) : (
        <Card className="mt-5" title={t('visit.journey')}>
          <ol>
            {visitSteps.map((step, index) => {
              const state = states[step];
              const text = textOf(step, state);
              return (
                <li key={step} className="relative flex gap-4 pb-6 last:pb-0">
                  {index < visitSteps.length - 1 && (
                    <span
                      aria-hidden
                      className={cx(
                        'absolute start-[17px] top-9 bottom-0 w-0.5',
                        state === 'done' ? 'bg-blue' : 'bg-border',
                      )}
                    />
                  )}
                  <span
                    aria-hidden
                    className={cx(
                      'grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold',
                      looks[state],
                    )}
                  >
                    {state === 'done' ? (
                      <Icon name="check" className="size-5" />
                    ) : state === 'failed' ? (
                      '✕'
                    ) : (
                      index + 1
                    )}
                  </span>
                  <div className="min-w-0 grow">
                    <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span className="font-bold">{t(`visit.steps.${step}.title`)}</span>
                      <span
                        className={cx(
                          'text-xs font-semibold',
                          state === 'failed'
                            ? 'text-red'
                            : state === 'now'
                              ? 'text-ink'
                              : 'text-steel',
                        )}
                      >
                        {t(`visit.state.${state}`)}
                      </span>
                    </p>
                    {text && <p className="text-sm text-steel">{text}</p>}
                    {step === 'review' && visit.reviewNote && (
                      <p className="text-sm">{t('visit.reason', { note: visit.reviewNote })}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        {visit.pass && (
          <ButtonLink href={`/visitors/${visit.id}/pass`} size="lg">
            {t('visit.view')}
          </ButtonLink>
        )}
        {visit.canCancel && (
          <ActionButton
            path={`visitors/${visit.id}/cancel`}
            variant="danger-outline"
            size="lg"
            done={t('visit.cancelled')}
            confirm={{
              title: t('visit.sheet'),
              text: t('visit.sheetText', { name: visit.name }),
              yes: t('visit.cancel'),
              no: t('visit.keep'),
            }}
          >
            {t('visit.cancel')}
          </ActionButton>
        )}
        {!visit.canCancel && (
          <ButtonLink href="/visitors/new" size="lg" variant={visit.pass ? 'outline' : 'primary'}>
            {t(visit.status === 'REJECTED' ? 'visit.another' : 'visit.new')}
          </ButtonLink>
        )}
      </div>
    </>
  );
}
