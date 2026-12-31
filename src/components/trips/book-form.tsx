'use client';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { TextField } from '@/components/ui/field';
import { Card, Chip, Notice } from '@/components/ui/parts';
import { api, ApiError } from '@/lib/api';
import { cx } from '@/lib/cx';
import { useAction } from '@/lib/use-action';
import { maxPassengers, type FamilyMember, type Passenger, type TripDetails } from '@/shared';
import { TripBill } from './bill';
import { TripPay } from './trip-pay';

export function TripBookForm({
  trip,
  people,
  photo,
}: {
  trip: TripDetails;
  people: FamilyMember[];
  photo: ReactNode;
}) {
  const t = useTranslations('tripBook');
  const relation = useTranslations('relation');
  const [friends, setFriends] = useState<Passenger[]>([]);
  const [chosen, setChosen] = useState<string[]>(() =>
    people
      .filter((person) => !person.relation && !trip.seated.includes(person.memberNo))
      .map((person) => person.memberNo),
  );
  const [number, setNumber] = useState('');
  const [problem, setProblem] = useState<string>();
  const { run, busy, error, setError } = useAction();
  const rows = [
    ...people.map((person) => ({
      memberNo: person.memberNo,
      name: person.relation ? person.fullName : t('you', { name: person.fullName }),
      kind: person.relation ? relation(person.relation) : t('member'),
    })),
    ...friends.map((friend) => ({ ...friend, kind: t('guest') })),
  ];
  const tooMany = chosen.length > trip.seatsLeft;
  const known: Record<string, string> = { NOT_FOUND: t('notFound'), CONFLICT: t('already') };
  const answer = error instanceof ApiError ? known[error.code] : undefined;

  const add = async () => {
    const wanted = number.trim();
    setError(null);
    if (!wanted) return;
    if (rows.some((row) => row.memberNo === wanted)) return setProblem(t('listed'));
    setProblem(undefined);
    const result = await run(() =>
      api<Passenger>('POST', `trips/${trip.id}/passengers`, { body: { number: wanted } }),
    );
    if (!result) return;
    setFriends([...friends, result.data]);
    setChosen([...chosen, result.data.memberNo]);
    setNumber('');
  };
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_390px]">
      <Card title={t('who')} note={t('whoText')}>
        <ul className="space-y-3">
          {rows.map((row) => {
            const seated = trip.seated.includes(row.memberNo);
            const on = chosen.includes(row.memberNo);
            return (
              <li key={row.memberNo}>
                <label
                  className={cx(
                    'flex min-h-16 items-center gap-4 rounded-xl border px-4 py-3',
                    on ? 'border-blue bg-tint' : 'border-border bg-white',
                  )}
                >
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-blue"
                    checked={on}
                    disabled={seated}
                    onChange={() =>
                      setChosen(
                        on
                          ? chosen.filter((memberNo) => memberNo !== row.memberNo)
                          : [...chosen, row.memberNo],
                      )
                    }
                  />
                  <span className="grow">
                    <span className="block font-bold">{row.name}</span>
                    <span className="block text-sm text-steel">
                      {t('id', { relation: row.kind, memberNo: row.memberNo })}
                    </span>
                  </span>
                  {seated && <Chip tone="lime">{t('seated')}</Chip>}
                </label>
              </li>
            );
          })}
        </ul>
        <form
          method="post"
          noValidate
          className="mt-6 border-t border-border pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <h3 className="mb-3 font-bold">{t('add')}</h3>
          <div className="flex flex-wrap items-start gap-3">
            <TextField
              label={t('field')}
              hideLabel
              placeholder={t('placeholder')}
              hint={t('note')}
              error={problem ?? answer}
              inputMode="numeric"
              autoComplete="off"
              className="min-w-0 grow basis-48"
              value={number}
              onChange={(event) => setNumber(event.target.value)}
            />
            <Button type="submit" variant="navy" size="lg" busy={busy}>
              {t('verify')}
            </Button>
          </div>
          {!answer && <Failure error={error} />}
        </form>
      </Card>
      <Card className="lg:sticky lg:top-24">
        <TripBill trip={trip} count={chosen.length} photo={photo} />
        <div role="status" className="my-4 empty:hidden">
          {(tooMany || chosen.length > maxPassengers) && (
            <Notice tone="amber">
              {tooMany
                ? t('tooMany', { count: trip.seatsLeft })
                : t('max', { count: maxPassengers })}
            </Notice>
          )}
          {!chosen.length && <Notice>{t('nobody')}</Notice>}
        </div>
        <div className="mt-4">
          <TripPay
            tripId={trip.id}
            passengers={chosen}
            pricePiastres={trip.pricePiastres}
            disabled={!chosen.length || tooMany || chosen.length > maxPassengers}
          />
        </div>
      </Card>
    </div>
  );
}
