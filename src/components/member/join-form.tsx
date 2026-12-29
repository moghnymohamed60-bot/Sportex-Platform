'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Checkbox, Choices } from '@/components/ui/field';
import { Facts, Notice } from '@/components/ui/parts';
import { api } from '@/lib/api';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import type { JoinOptions, Registration } from '@/shared';

/** Who joins, whether they can, and the request to the club. */
export function JoinForm({ sport, team, people }: JoinOptions) {
  const t = useTranslations('register');
  const router = useRouter();
  const { run, busy, error } = useAction();
  const [who, setWho] = useState(
    (people.find((person) => person.state === 'OPEN' && !person.outsideAgeGroup) ?? people[0])
      ?.memberId,
  );
  const [agreed, setAgreed] = useState(false);
  const person = people.find((one) => one.memberId === who);
  if (!person) return null;
  const { state } = person;
  const mayAgree = state === 'NEEDS_CONSENT' && person.canConsent;
  const open = state === 'OPEN' || mayAgree;
  const kind =
    team.kind === 'PROGRAMME'
      ? 'kindTraining'
      : sport.category === 'TEAM'
        ? 'kindTeam'
        : 'kindIndividual';
  return (
    <div className="space-y-5">
      {people.length > 1 && (
        <Choices
          label={t('who')}
          value={who}
          onChange={(id) => {
            setWho(id);
            setAgreed(false);
          }}
          options={people.map((one) => ({
            value: one.memberId,
            label: one.fullName,
            text: one.you ? t('you') : t('ageValue', { age: one.age, date: f.date(one.birthDate) }),
          }))}
        />
      )}
      <Facts
        items={[
          [sport.name, t(kind)],
          [t('member'), t('memberValue', { name: person.fullName, memberNo: person.memberNo })],
          [t('age'), t('ageValue', { age: person.age, date: f.date(person.birthDate) })],
          [t(team.kind === 'PROGRAMME' ? 'programme' : 'ageGroup'), team.name],
          [t('level'), t('levelValue')],
        ]}
      />
      {person.outsideAgeGroup && open && <Notice tone="amber">{t('otherAge')}</Notice>}
      {mayAgree ? (
        <Checkbox
          label={t('consent', { name: person.fullName })}
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
      ) : (
        state !== 'OPEN' && (
          <Notice tone={state === 'PENDING' ? 'blue' : 'red'}>
            {person.you
              ? t(`state.${state}.text`)
              : t(`state.${state}.other`, { name: person.fullName })}
          </Notice>
        )
      )}
      <Failure error={error} />
      <Button
        size="cta"
        className="w-full"
        busy={busy}
        disabled={!open || (mayAgree && !agreed)}
        onClick={async () => {
          const result = await run(() =>
            api<Registration>('POST', 'registrations', {
              body: { teamId: team.id, memberId: person.memberId, guardianConsent: agreed },
            }),
          );
          if (result) router.push(`/register/status/${result.data.id}?sent=1`);
        }}
      >
        {state === 'OPEN' || mayAgree ? t('send') : t(`state.${state}.button`)}
      </Button>
    </div>
  );
}
