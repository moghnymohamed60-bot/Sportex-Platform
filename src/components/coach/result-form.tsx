'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Counter } from '@/components/ui/counter';
import { Dialog } from '@/components/ui/dialog';
import { Failure } from '@/components/ui/failure';
import { Select, TextArea } from '@/components/ui/field';
import { Card, Chip, Facts, Success } from '@/components/ui/parts';
import { api } from '@/lib/api';
import * as f from '@/lib/format';
import { ordinal, outcome } from '@/lib/ordinal';
import { useAction } from '@/lib/use-action';
import type { CoachMatch, ResultSaved } from '@/shared';

const words = { won: 'win', lost: 'loss', drawn: 'draw' } as const;

export function ResultForm(props: CoachMatch) {
  const { match, team, players, rule, scorers, now } = props;
  const t = useTranslations('coach.record');
  const all = useTranslations();
  const router = useRouter();
  const { run, busy, error } = useAction();
  const [own, setOwn] = useState(match.scoreFor ?? 0);
  const [other, setOther] = useState(match.scoreAgainst ?? 0);
  const [given, setGiven] = useState<Record<string, { points: number; assists: number }>>(() =>
    Object.fromEntries(
      scorers.map(({ playerId, points, assists = 0 }) => [playerId, { points, assists }]),
    ),
  );
  const [best, setBest] = useState(props.playerOfMatchId ?? '');
  const [note, setNote] = useState(props.note ?? '');
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<ResultSaved | null>(null);

  if (saved) {
    const { match: result, league } = saved;
    return (
      <Success
        title={t('saved')}
        text={t('outcome', {
          outcome: all(`result.${outcome(result)}`),
          score: `${result.scoreFor}–${result.scoreAgainst}`,
          opponent: result.opponent,
        })}
        icon="trophy"
        actions={
          <>
            <ButtonLink href={`/coach/results?team=${team.id}`}>{t('back')}</ButtonLink>
            <ButtonLink href={`/coach/standings?team=${team.id}`} variant="outline">
              {all('coach.results.table')}
            </ButtonLink>
          </>
        }
      >
        <p className="text-center text-sm text-steel">
          {league &&
            `${f.dots(
              all('coach.home.place', { place: ordinal(all, league.position), count: league.of }),
              all('standings.pts', { count: league.points }),
            )}. `}
          {t('savedText')}
        </p>
      </Success>
    );
  }

  const how = outcome({ scoreFor: own, scoreAgainst: other });
  const sum = Object.values(given).reduce((total, { points }) => total + points, 0);
  const tooMany = sum > own;
  const set = (id: string, change: Partial<{ points: number; assists: number }>) =>
    setGiven({ ...given, [id]: { points: 0, assists: 0, ...given[id], ...change } });
  const save = async () => {
    const result = await run(() =>
      api<ResultSaved>('PUT', `coach/matches/${match.id}/result`, {
        body: {
          scoreFor: own,
          scoreAgainst: other,
          scorers: Object.entries(given)
            .filter(
              ([id, row]) =>
                row.points || row.assists || scorers.some(({ playerId }) => playerId === id),
            )
            .map(([playerId, row]) => ({ playerId, ...row })),
          playerOfMatchId: best || undefined,
          note: note.trim() || undefined,
        },
      }),
    );
    setAsking(false);
    if (!result) return;
    setSaved(result.data);
    window.scrollTo(0, 0);
    router.refresh();
  };
  const counter = (name: string) => ({
    less: all('coach.player.less', { name }),
    more: all('coach.player.moreOf', { name }),
  });
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (tooMany) return;
        if (match.startsAt > now) setAsking(true);
        else void save();
      }}
    >
      <Card title={t('details')}>
        <Facts
          columns={3}
          items={[
            [t('opponent'), match.opponent],
            [t('date'), f.moment(match.startsAt)],
            [t('place'), f.dots(match.location, all(`venue.${match.venue}`))],
            [t('round'), match.round],
          ]}
        />
      </Card>
      <Card title={t('final')}>
        <div className="flex flex-wrap items-end gap-6">
          <Counter
            label={team.name}
            value={own}
            max={300}
            onChange={setOwn}
            {...counter(team.name)}
          />
          <Counter
            label={match.opponent}
            value={other}
            max={300}
            onChange={setOther}
            {...counter(match.opponent)}
          />
          <p
            role="status"
            className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-steel"
          >
            <Chip tone={how === 'won' ? 'lime' : how === 'lost' ? 'red' : 'grey'}>
              {f.dots(t(words[how]), rule && t('gain', { count: rule[words[how]] }))}
            </Chip>
            {t('outcomeNote')}
          </p>
        </div>
      </Card>
      <Card
        title={t('contributions')}
        note={t('contributionsNote')}
        aside={<Chip tone={tooMany ? 'red' : 'blue'}>{t('sum', { sum, score: own })}</Chip>}
      >
        <ul className="divide-y divide-border">
          {players.map(({ id, name, shirtNo }) => {
            const row = given[id] ?? { points: 0, assists: 0 };
            const points = `${t('points')}, ${name}`;
            const assists = `${t('assists')}, ${name}`;
            return (
              <li key={id} className="grid items-center gap-3 py-3 sm:grid-cols-[1fr_auto_auto]">
                <p className="font-bold">{shirtNo === null ? name : `${name} #${shirtNo}`}</p>
                <div className="flex items-center gap-2 text-xs text-steel">
                  <span aria-hidden className="w-14 sm:text-end">
                    {t('points')}
                  </span>
                  <Counter
                    hideLabel
                    label={points}
                    value={row.points}
                    invalid={tooMany && row.points > 0}
                    onChange={(value) => set(id, { points: value })}
                    {...counter(points)}
                  />
                </div>
                <div className="flex items-center gap-2 text-xs text-steel">
                  <span aria-hidden className="w-14 sm:text-end">
                    {t('assists')}
                  </span>
                  <Counter
                    hideLabel
                    label={assists}
                    value={row.assists}
                    onChange={(value) => set(id, { assists: value })}
                    {...counter(assists)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card>
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label={t('best')} value={best} onChange={(event) => setBest(event.target.value)}>
            <option value="">{t('nobody')}</option>
            {players.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <TextArea
            rows={2}
            maxLength={500}
            label={all('common.optional', { label: t('note') })}
            placeholder={t('notePlaceholder')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      </Card>
      {tooMany && (
        <p role="alert" className="font-semibold text-red">
          {t('tooMany', { sum, score: own })}
        </p>
      )}
      <Failure error={error} />
      <Button type="submit" size="cta" className="w-full sm:w-auto" busy={busy} disabled={tooMany}>
        {t('save')}
      </Button>
      {asking && (
        <Dialog title={t('earlyTitle')} onClose={() => setAsking(false)}>
          <p className="mb-5 text-sm text-steel">
            {t('earlyText', { date: f.fullDay(match.startsAt) })}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button busy={busy} onClick={() => void save()}>
              {t('earlyYes')}
            </Button>
            <Button variant="outline" onClick={() => setAsking(false)}>
              {t('earlyNo')}
            </Button>
          </div>
        </Dialog>
      )}
    </form>
  );
}
