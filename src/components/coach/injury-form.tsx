'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Choices, Select, Switch, TextArea } from '@/components/ui/field';
import { Success } from '@/components/ui/parts';
import { api } from '@/lib/api';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import {
  bodyAreas,
  bodySides,
  type BodyArea,
  type BodySide,
  hasSide,
  type InjuryForm as Form,
  type InjurySent,
  reportInjurySchema,
} from '@/shared';

export function ChoosePlayer({
  players,
  current = '',
}: {
  players: { id: string; label: string }[];
  current?: string;
}) {
  const t = useTranslations('coach.injury');
  const router = useRouter();
  return (
    <Select
      label={t('player')}
      value={current}
      onChange={(event) => router.push(`/coach/injury?player=${event.target.value}`)}
    >
      <option value="" disabled>
        {t('choosePlayer')}
      </option>
      {players.map(({ id, label }) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </Select>
  );
}

/** What the coach saw. Only the doctor reads it afterwards. */
export function InjuryForm({ player, moments, doctor }: Form) {
  const t = useTranslations('coach.injury');
  const areas = useTranslations('staff.areas');
  const router = useRouter();
  const { run, busy, error } = useAction();
  const [moment, setMoment] = useState(0);
  const [area, setArea] = useState<BodyArea | null>(null);
  const [side, setSide] = useState<BodySide | null>(null);
  const [pain, setPain] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [stop, setStop] = useState(true);
  const [missing, setMissing] = useState(false);
  const [sent, setSent] = useState<InjurySent | null>(null);

  if (sent) {
    const names = { name: f.firstName(player.name), doctor: sent.doctor ?? t('clubDoctor') };
    return (
      <Success
        title={t('sent')}
        text={t(sent.status === 'MEDICAL_HOLD' ? 'sentHold' : 'sentPlain', names)}
        actions={
          <>
            <ButtonLink href={`/coach/players/${player.id}`}>{t('toPlayer')}</ButtonLink>
            <ButtonLink href="/coach/injury" variant="outline">
              {t('another')}
            </ButtonLink>
          </>
        }
      >
        <p className="text-center text-sm text-steel">{t('private')}</p>
      </Success>
    );
  }

  const chosen = moments[moment];
  const body = {
    bodyArea: area,
    side: (area && hasSide(area) && side) || undefined,
    painLevel: pain,
    description: text,
    happenedAt: moment ? chosen?.at : undefined,
    sessionId: chosen?.sessionId ?? undefined,
    stopTraining: stop,
  };
  const checked = reportInjurySchema.safeParse(body);
  return (
    <form
      method="post"
      noValidate
      className="space-y-6"
      onSubmit={async (event) => {
        event.preventDefault();
        setMissing(!checked.success);
        if (!checked.success) return;
        const result = await run(() =>
          api<InjurySent>('POST', `coach/players/${player.id}/injury`, { body: checked.data }),
        );
        if (!result) return;
        setSent(result.data);
        window.scrollTo(0, 0);
        router.refresh();
      }}
    >
      <Select
        label={t('when')}
        value={moment}
        onChange={(event) => setMoment(Number(event.target.value))}
      >
        {moments.map(({ at, title }, index) => (
          <option key={index} value={index}>
            {f.dots(index ? f.moment(at) : t('now'), title && t('during', { title }))}
          </option>
        ))}
      </Select>
      <Choices
        label={t('where')}
        columns="grid-cols-2 sm:grid-cols-4"
        value={area}
        onChange={setArea}
        options={bodyAreas.map((value) => ({ value, label: areas(value) }))}
      />
      {area && hasSide(area) && (
        <Choices
          label={t('side')}
          columns="grid-cols-3"
          value={side}
          onChange={setSide}
          options={bodySides.map((value) => ({ value, label: t(`sides.${value}`) }))}
        />
      )}
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">{t('pain')}</legend>
        <p className="mb-2 text-xs text-steel">{t('painText')}</p>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-11">
          {Array.from({ length: 11 }, (_, level) => (
            <button
              key={level}
              type="button"
              aria-pressed={pain === level}
              onClick={() => setPain(level)}
              className={cx(
                'min-h-11 rounded-lg border font-bold',
                pain === level
                  ? 'border-blue bg-blue text-white'
                  : 'border-border bg-bg hover:border-blue',
              )}
            >
              {level}
            </button>
          ))}
        </div>
      </fieldset>
      <TextArea
        label={t('what')}
        placeholder={t('whatPlaceholder')}
        maxLength={2000}
        value={text}
        hint={t('private')}
        onChange={(event) => setText(event.target.value)}
      />
      <Switch
        label={t('stop')}
        text={t('stopText', { name: f.firstName(player.name) })}
        checked={stop}
        onChange={setStop}
      />
      {missing && !checked.success && (
        <p role="alert" className="text-sm font-semibold text-red">
          {t('missing')}
        </p>
      )}
      <Failure error={error} />
      <Button type="submit" variant="danger" size="lg" className="w-full" busy={busy}>
        {t('notify')}
      </Button>
      <p className="text-center text-xs text-steel">
        {t('sendsTo', { doctor: doctor ?? t('clubDoctor') })}
      </p>
    </form>
  );
}
