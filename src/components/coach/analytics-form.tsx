'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Counter } from '@/components/ui/counter';
import { Failure } from '@/components/ui/failure';
import { Choices, TextArea } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card, Chip } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api, ApiError } from '@/lib/api';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import {
  type PlayerRating,
  type PlayerStats,
  type RatedSession,
  ratingSchema,
  type SaveAnalyticsInput,
  statsSchema,
} from '@/shared';

const main = ['points', 'assists', 'rebounds', 'steals', 'turnovers', 'minutes'] as const;
const shots = [
  ['fieldGoals', 'fieldGoalsMade', 'fieldGoalsTried'],
  ['threes', 'threesMade', 'threesTried'],
  ['freeThrows', 'freeThrowsMade', 'freeThrowsTried'],
] as const;
const marks = ['effort', 'skill', 'teamwork'] as const;
const zero: PlayerStats = {
  minutes: 0,
  points: 0,
  rebounds: 0,
  assists: 0,
  steals: 0,
  turnovers: 0,
  fieldGoalsMade: 0,
  fieldGoalsTried: 0,
  threesMade: 0,
  threesTried: 0,
  freeThrowsMade: 0,
  freeThrowsTried: 0,
};

/** Numbers, ratings and a comment. All of it belongs to one match or session. */
export function AnalyticsForm({
  player,
  rateable,
}: {
  player: { id: string; name: string };
  rateable: RatedSession[];
}) {
  const t = useTranslations('coach.player');
  const all = useTranslations();
  const [id, setId] = useState(rateable[0]?.sessionId ?? '');
  const session = rateable.find(({ sessionId }) => sessionId === id);
  return (
    <div className="space-y-5">
      <Card title={t('analytics')} note={t('choose')}>
        <Choices
          hideLabel
          label={t('chooseTitle')}
          columns="sm:grid-cols-2 lg:grid-cols-3"
          value={id}
          onChange={setId}
          options={rateable.map((entry) => ({
            value: entry.sessionId,
            label: entry.match
              ? all('session.versus', { opponent: entry.match.opponent })
              : entry.title,
            text: f.dots(
              f.shortDay(entry.startsAt),
              entry.match && `${entry.match.scoreFor}–${entry.match.scoreAgainst}`,
              t(entry.rating ? 'rated' : 'new'),
            ),
          }))}
        />
      </Card>
      {session && (
        <OneSession
          // Fresh numbers from the server start the form again.
          key={`${id}${JSON.stringify([session.stats, session.rating])}`}
          player={player}
          session={session}
        />
      )}
    </div>
  );
}

function OneSession({
  player,
  session,
}: {
  player: { id: string; name: string };
  session: RatedSession;
}) {
  const t = useTranslations('coach.player');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const [stats, setStats] = useState(session.stats ?? zero);
  const [rating, setRating] = useState<Partial<PlayerRating>>(session.rating ?? {});
  const [comment, setComment] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const first = f.firstName(player.name);
  const changed = JSON.stringify(stats) !== JSON.stringify(session.stats ?? zero);
  const rated = JSON.stringify(rating) !== JSON.stringify(session.rating ?? {});
  const good = !session.match || statsSchema.safeParse(stats).success;

  const save = async () => {
    const marked = ratingSchema.safeParse(rating);
    setProblem(null);
    if (!good) return setProblem(t('shots'));
    if (rated && !marked.success) return setProblem(t('rateAll'));
    const body: SaveAnalyticsInput = {
      sessionId: session.sessionId,
      stats: session.match && changed ? stats : undefined,
      rating: rated ? marked.data : undefined,
      comment: comment.trim() || undefined,
    };
    if (!body.stats && !body.rating && !body.comment) return setProblem(t('nothing'));
    if (!(await run(() => api('PUT', `coach/players/${player.id}/analytics`, { body })))) return;
    toast(`${t('saved')}. ${t('savedText')}`);
    setComment('');
    router.refresh();
  };
  const tooMany = error instanceof ApiError && error.fields?.['stats.points'];
  const counter = (name: keyof PlayerStats, label: string) => (
    <Counter
      label={label}
      value={stats[name]}
      max={name === 'minutes' ? 100 : 200}
      onChange={(value) => setStats({ ...stats, [name]: value })}
      less={t('less', { name: label })}
      more={t('moreOf', { name: label })}
    />
  );
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {session.match ? (
        <Card title={t('stats')} note={t('tap')}>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
            {main.map((name) => (
              <div key={name}>{counter(name, t(name))}</div>
            ))}
          </div>
          <h3 className="mt-6 mb-3 font-bold">{t('shooting')}</h3>
          <div className="space-y-4">
            {shots.map(([shot, made, tried]) => (
              <div
                key={shot}
                className="flex flex-wrap items-end gap-3 border-t border-border pt-4 first:border-0 first:pt-0"
              >
                {counter(made, t('made', { shot: t(shot) }))}
                {counter(tried, t('tried', { shot: t(shot) }))}
                <Chip>
                  {stats[tried] ? `${Math.round((stats[made] / stats[tried]) * 100)}%` : '–'}
                </Chip>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <Card>
          <p className="text-steel">{t('noStats')}</p>
        </Card>
      )}
      <Card title={t('coachRating')}>
        <div className="grid gap-5 sm:grid-cols-3">
          {marks.map((name) => (
            <fieldset key={name}>
              <legend className="mb-1 text-sm font-semibold">{t(name)}</legend>
              <div className="flex">
                {([1, 2, 3, 4, 5] as const).map((count) => (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={rating[name] === count}
                    aria-label={t('rate', { name: t(name), count })}
                    onClick={() => setRating({ ...rating, [name]: count })}
                    className="grid size-11 place-items-center"
                  >
                    <Icon
                      name="star"
                      className={cx(
                        'size-7',
                        count <= (rating[name] ?? 0) ? 'fill-current text-blue' : 'text-steel',
                      )}
                    />
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </Card>
      <Card>
        <TextArea
          label={t('comment', { name: first })}
          placeholder={t('commentPlaceholder')}
          hint={t('commentText', { name: first })}
          maxLength={1000}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
      </Card>
      {problem && (
        <p role="alert" className="font-semibold text-red">
          {problem}
        </p>
      )}
      <Failure
        error={error}
        overrides={
          tooMany
            ? { VALIDATION_FAILED: t('tooMany', { score: session.match?.scoreFor ?? 0 }) }
            : undefined
        }
      />
      <Button type="submit" size="cta" className="w-full sm:w-auto" busy={busy}>
        {t('save')}
      </Button>
    </form>
  );
}
