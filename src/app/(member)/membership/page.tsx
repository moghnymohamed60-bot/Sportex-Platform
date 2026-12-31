import { getTranslations } from 'next-intl/server';
import { Logo } from '@/components/ui/logo';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Facts, LinkCard, Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { daysBetween } from '@/lib/time';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { mainMemberAge } from '@/shared';

export const generateMetadata = titled('membership.title');

export default async function MembershipPage() {
  const actor = await requireRole('MEMBER');
  const [t, view] = await Promise.all([getTranslations(), services().membership.overview(actor)]);
  const { period, owed, renewedUntil, switchRequest } = view;
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  const active = Boolean(period && period.endsOn >= view.today);
  const left = period ? daysBetween(view.today, period.endsOn) : 0;
  const switchText =
    switchRequest?.status === 'PENDING'
      ? t('membership.switchWaiting')
      : view.canSwitch
        ? t('membership.switchOpen')
        : t('membership.switchFrom', { age: mainMemberAge });
  return (
    <>
      <PageHead
        trail={[{ label: t('services.title'), href: '/services' }]}
        title={t('membership.title')}
      >
        <ButtonLink href="/membership/renew">{t('membership.renew')}</ButtonLink>
      </PageHead>

      <section className="on-navy rounded-card bg-navy p-6 text-white shadow-card sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <Logo on="navy" />
          <Chip tone={active ? 'lime' : 'red'}>
            {t(`membership.${active ? 'active' : period ? 'ended' : 'none'}`)}
          </Chip>
        </div>
        <h2 className="mt-6 text-2xl font-bold">{view.fullName}</h2>
        <p className="text-mist">{t(`memberType.${view.type}`)}</p>
        <dl className="mt-6 flex flex-wrap gap-x-12 gap-y-4 text-sm">
          <div>
            <dt className="text-mist">{t('membership.memberId')}</dt>
            <dd className="text-lg font-bold">{view.memberNo}</dd>
          </div>
          {period && (
            <div>
              <dt className="text-mist">{t('membership.validUntil')}</dt>
              <dd className="text-lg font-bold">{f.date(period.endsOn)}</dd>
            </div>
          )}
        </dl>
        {view.linkedTo && (
          <p className="mt-4 text-sm text-mist">
            {t('membership.linked', {
              name: view.linkedTo.fullName,
              memberNo: view.linkedTo.memberNo,
            })}
          </p>
        )}
      </section>

      <div className="mt-5 space-y-3">
        {renewedUntil && (
          <Notice tone="lime">{t('membership.renewed', { date: f.date(renewedUntil) })}</Notice>
        )}
        {owed && (
          <Notice tone="amber">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold">
                  {t('membership.owed', { price: money(owed.amountPiastres) })}
                </p>
                <p>{t('membership.owedText')}</p>
              </div>
              <ButtonLink href={`/membership/checkout?renewal=${owed.renewalId}&pay=1`}>
                {t('membership.payNow')}
              </ButtonLink>
            </div>
          </Notice>
        )}
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Card title={t(active ? 'membership.period' : 'membership.last')}>
            {period ? (
              <div className="flex flex-wrap items-center gap-6">
                {active && (
                  <p className="grid size-28 place-content-center rounded-full border-8 border-lime text-center">
                    <span className="text-3xl leading-none font-bold">{left}</span>
                    <span className="text-xs text-steel">
                      {t('membership.daysLeft', { count: left })}
                    </span>
                  </p>
                )}
                <div className="min-w-0 grow basis-48 text-sm">
                  <p>{t('membership.started', { date: f.date(period.startsOn) })}</p>
                  <p className="font-bold">
                    {t(`membership.${active ? 'renews' : 'endedOn'}`, {
                      date: f.date(period.endsOn),
                    })}
                  </p>
                  {active && <p className="mt-2 text-steel">{t('membership.early')}</p>}
                </div>
              </div>
            ) : (
              <p className="text-sm text-steel">{t('membership.noPeriod')}</p>
            )}
          </Card>
          <Card title={t('membership.details')}>
            <Facts
              items={[
                [t('membership.type'), t(`memberType.${view.type}`)],
                [t('membership.born'), f.date(view.birthDate)],
                [t('membership.since'), f.date(view.memberSince)],
                [
                  t('membership.fee'),
                  view.annualFeePiastres !== null && money(view.annualFeePiastres),
                ],
              ]}
            />
          </Card>
        </div>
        <section aria-label={t('membership.manage')} className="space-y-3">
          <LinkCard
            href="/family"
            icon="users"
            title={t('membership.family')}
            text={view.family.length ? view.family.join(', ') : t('membership.noFamily')}
          />
          <LinkCard
            href="/payments"
            icon="card"
            title={t('membership.payments')}
            text={
              view.lastPayment
                ? t('membership.lastPaid', { date: f.date(view.lastPayment.paidAt) })
                : t('membership.noPayments')
            }
          />
          {view.type === 'AFFILIATE' && (
            <LinkCard
              href="/membership/switch"
              icon="star"
              tone="lime"
              title={t('membership.switch')}
              text={switchText}
            />
          )}
        </section>
      </div>
    </>
  );
}
