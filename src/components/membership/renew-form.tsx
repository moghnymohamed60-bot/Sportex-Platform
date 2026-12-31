'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { Card, Chip } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { itemsText, readItems } from '@/lib/renewal-items';
import type { RenewalOptions } from '@/shared';

/** Who is renewed and for how long. The next page takes the money. */
export function RenewForm({ people, chosen }: RenewalOptions & { chosen?: string }) {
  const t = useTranslations('renew');
  const common = useTranslations('common');
  const relation = useTranslations('relation');
  const [plans, setPlans] = useState<Record<string, string>>(() =>
    Object.fromEntries(readItems(chosen).map((item) => [item.memberId, item.planId])),
  );
  const money = (amount: number) => common('money', { amount: f.pounds(amount) });
  const length = (months: number) =>
    months % 12 ? t('months', { count: months }) : t('years', { count: months / 12 });
  const open = people.filter((person) => person.plans.length && !person.renewedUntil);
  const picked = open.flatMap((person) => {
    const plan = person.plans.find(({ id }) => id === plans[person.memberId]);
    return plan ? [{ person, plan }] : [];
  });
  const total = picked.reduce((sum, { plan }) => sum + plan.pricePiastres, 0);
  return (
    <Card
      title={t('choose')}
      aside={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="soft"
            disabled={picked.length === open.length}
            onClick={() =>
              setPlans(
                Object.fromEntries(
                  open.map(({ memberId, plans: list }) => [
                    memberId,
                    plans[memberId] ?? list[0]?.id ?? '',
                  ]),
                ),
              )
            }
          >
            {t('all')}
          </Button>
          <Button variant="quiet" disabled={!picked.length} onClick={() => setPlans({})}>
            {t('clear')}
          </Button>
        </div>
      }
    >
      <ul className="space-y-3">
        {people.map((person) => {
          const plan = person.plans.find(({ id }) => id === plans[person.memberId]);
          const shown = plan ?? person.plans[0];
          const canRenew = open.includes(person);
          return (
            <li
              key={person.memberId}
              className={cx(
                'rounded-xl border p-4',
                plan ? 'border-blue bg-tint' : 'border-border bg-white',
              )}
            >
              <label className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-blue"
                  disabled={!canRenew}
                  checked={Boolean(plan)}
                  onChange={(event) =>
                    setPlans({
                      ...plans,
                      [person.memberId]: event.target.checked ? (person.plans[0]?.id ?? '') : '',
                    })
                  }
                />
                <span className="min-w-0 grow basis-40">
                  <span className="block font-bold">{person.fullName}</span>
                  <span className="block text-sm text-steel">
                    {f.dots(
                      person.relation && relation.has(person.relation)
                        ? relation(person.relation)
                        : t('you'),
                      t(`short.${person.type}`),
                      t('id', { memberNo: person.memberNo }),
                    )}
                  </span>
                </span>
                {person.renewedUntil ? (
                  <Chip tone="lime">{t('already', { date: f.date(person.renewedUntil) })}</Chip>
                ) : shown ? (
                  <span className="text-end">
                    <span className="block font-bold text-ink">{money(shown.pricePiastres)}</span>
                    <span className="block text-xs text-steel">
                      {t('period', {
                        period: `${f.date(shown.period.startsOn)} – ${f.date(shown.period.endsOn)}`,
                      })}
                    </span>
                  </span>
                ) : (
                  <Chip tone="grey">{t('noPlan')}</Chip>
                )}
              </label>
              {plan && person.plans.length > 1 && (
                <Select
                  label={t('plan', { name: f.firstName(person.fullName) })}
                  className="mt-3 max-w-sm"
                  value={plan.id}
                  onChange={(event) =>
                    setPlans({ ...plans, [person.memberId]: event.target.value })
                  }
                >
                  {person.plans.map((one) => (
                    <option key={one.id} value={one.id}>
                      {f.dots(one.name, length(one.months), money(one.pricePiastres))}
                    </option>
                  ))}
                </Select>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-0 -mx-5 mt-5 -mb-5 flex flex-wrap items-center gap-3 rounded-b-card border-t border-border bg-white px-5 py-4 sm:-mx-6 sm:-mb-6 sm:px-6">
        <p className="grow" role="status">
          <span className="block font-bold">
            {picked.length ? t('selected', { count: picked.length }) : t('nobodyYet')}
          </span>
          {picked.length > 0 && (
            <span className="block text-sm text-steel">{t('total', { price: money(total) })}</span>
          )}
        </p>
        {picked.length ? (
          <ButtonLink
            size="lg"
            href={`/membership/checkout?items=${itemsText(
              picked.map(({ person, plan }) => ({ memberId: person.memberId, planId: plan.id })),
            )}`}
          >
            {t('review')}
          </ButtonLink>
        ) : (
          <Button size="lg" disabled>
            {t('review')}
          </Button>
        )}
      </div>
    </Card>
  );
}
