import { getTranslations } from 'next-intl/server';
import { RenewalCheckout } from '@/components/pay/renewal-checkout';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead, Success } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { itemsText, readItems } from '@/lib/renewal-items';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('renew.confirm');

interface Person {
  memberId: string;
  fullName: string;
  memberNo: string;
  plan: string;
  startsOn: string;
  endsOn: string;
  pricePiastres: number;
}

/** First with the people who were chosen, then with the renewal that waits for its money. */
export default async function RenewalCheckoutPage({
  searchParams,
}: PageProps<'/membership/checkout'>) {
  const actor = await requireRole('MEMBER');
  const query = await searchParams;
  const { membership } = services();
  const t = await getTranslations();
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  const id = idOf(query.renewal);
  const renewal = id ? await orNotFound(membership.get(actor, id)) : undefined;
  const items = readItems(one(query.items));
  let people: Person[] = renewal?.people ?? [];
  if (!renewal && items.length) {
    const options = await membership.options(actor);
    people = items.flatMap(({ memberId, planId }) => {
      const person = options.people.find((other) => other.memberId === memberId);
      const plan = person?.plans.find((other) => other.id === planId);
      return person && plan && !person.renewedUntil
        ? [{ ...person, plan: plan.name, ...plan.period, pricePiastres: plan.pricePiastres }]
        : [];
    });
  }
  const total = people.reduce((sum, person) => sum + person.pricePiastres, 0);
  const trail = [
    { label: t('services.title'), href: '/services' },
    { label: t('renew.title'), href: '/membership/renew' },
  ];
  const back = (
    <ButtonLink href="/membership" size="lg">
      {t('renew.view')}
    </ButtonLink>
  );

  if (!people.length) {
    return (
      <>
        <PageHead trail={trail} title={t('renew.confirm')} />
        <Card>
          <Empty icon="users" title={t('renew.missing.title')} text={t('renew.missing.text')}>
            <ButtonLink href="/membership/renew">{t('renew.choose')}</ButtonLink>
          </Empty>
        </Card>
      </>
    );
  }

  const list = (
    <ul className="divide-y divide-border">
      {people.map((person) => (
        <li key={person.memberId} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
          <div>
            <p className="font-bold">{person.fullName}</p>
            <p className="text-sm text-steel">
              {f.dots(t('renew.id', { memberNo: person.memberNo }), person.plan)}
            </p>
            <p className="text-sm text-steel">
              {t('renew.period', {
                period: `${f.date(person.startsOn)} – ${f.date(person.endsOn)}`,
              })}
            </p>
          </div>
          <p className="font-bold">{money(person.pricePiastres)}</p>
        </li>
      ))}
    </ul>
  );

  const { payment } = renewal ?? {};
  if (renewal?.completed) {
    return (
      <Success
        title={t('renew.done', { count: people.length })}
        text={t('renew.paid', { price: money(renewal.amountPiastres) })}
        actions={back}
      >
        <Card>{list}</Card>
      </Success>
    );
  }
  if (payment?.status === 'SUCCEEDED') {
    return (
      <Success
        tone="red"
        icon="info"
        title={t('renew.refunded.title')}
        text={t('renew.refunded.text')}
        actions={back}
      />
    );
  }
  if (renewal && payment?.method === 'AT_CLUB' && !query.pay) {
    return (
      <Success
        icon="card"
        title={t('renew.clubTitle')}
        text={t('renew.clubText')}
        actions={
          <>
            {back}
            <ButtonLink
              href={`/membership/checkout?renewal=${renewal.id}&pay=1`}
              size="lg"
              variant="outline"
            >
              {t('membership.payNow')}
            </ButtonLink>
          </>
        }
      >
        <Card title={t('renew.clubCard', { price: money(renewal.amountPiastres) })}>{list}</Card>
      </Success>
    );
  }
  return (
    <>
      <PageHead trail={trail} title={t('renew.confirm')}>
        {!renewal && (
          <ButtonLink
            href={`/membership/renew?items=${itemsText(readItems(one(query.items)))}`}
            variant="outline"
          >
            ‹ {t('renew.change')}
          </ButtonLink>
        )}
      </PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title={t('renew.summary')} className="border-t-8 border-t-lime">
          {list}
          <p className="flex justify-between border-t border-border pt-4 text-lg font-bold">
            <span>{t('renew.sum')}</span>
            <span className="text-ink">{money(total)}</span>
          </p>
        </Card>
        <Card title={t('renew.method')}>
          <RenewalCheckout
            items={people.map(({ memberId }) => ({
              memberId,
              planId: items.find((item) => item.memberId === memberId)?.planId ?? '',
            }))}
            renewal={renewal}
            price={money(total)}
          />
        </Card>
      </div>
    </>
  );
}
