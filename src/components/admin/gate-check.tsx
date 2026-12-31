'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useErrorText } from '@/components/ui/failure';
import { Choices, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Empty, Facts, Success } from '@/components/ui/parts';
import { api } from '@/lib/api';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { ageOn, type GateVisit } from '@/shared';
import { Scanner } from './scanner';

const reasons = ['noId', 'wrongPerson', 'behaviour', 'other'] as const;
type Reason = (typeof reasons)[number];

/** Checks a pass, shows who it is for, and only then lets the person in. */
export function GateCheck() {
  const t = useTranslations('staff.gate');
  const common = useTranslations('common');
  const router = useRouter();
  const text = useErrorText();
  const { run, busy, error, setError } = useAction();
  const [typed, setTyped] = useState('');
  const [code, setCode] = useState('');
  const [missing, setMissing] = useState(false);
  const [visit, setVisit] = useState<GateVisit | null>(null);
  const [over, setOver] = useState<'admitted' | 'denied' | null>(null);
  const [denying, setDenying] = useState(false);
  const [reason, setReason] = useState<Reason>('noId');
  const [what, setWhat] = useState('');
  const [whatMissing, setWhatMissing] = useState(false);

  const start = () => {
    setTyped('');
    setVisit(null);
    setOver(null);
    setError(null);
  };
  const check = async (wanted: string) => {
    setMissing(!wanted.trim());
    if (!wanted.trim()) return;
    setVisit(null);
    setOver(null);
    setCode(wanted);
    const result = await run(() =>
      api<GateVisit>('POST', 'gate/passes/check', { body: { code: wanted } }),
    );
    if (result) setVisit(result.data);
  };
  const finish = async (state: 'admitted' | 'denied', why?: string) => {
    const path = state === 'admitted' ? 'gate/passes/enter' : 'gate/passes/deny';
    if (!(await run(() => api('POST', path, { body: { code, reason: why } })))) return;
    setDenying(false);
    setOver(state);
    router.refresh();
  };
  const refuse = () => {
    const words = reason === 'other' ? what.trim() : t(`reasons.${reason}`);
    setWhatMissing(words.length < 3);
    if (words.length >= 3) void finish('denied', words);
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card title={t('pass')} note={t('passNote')}>
        <Scanner
          onCode={(found) => {
            setTyped(found);
            void check(found);
          }}
        />
        <form
          method="post"
          noValidate
          className="mt-5 flex flex-wrap items-start gap-3 border-t border-border pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            void check(typed);
          }}
        >
          <TextField
            className="min-w-48 grow"
            label={t('code')}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            error={missing ? t('codeMissing') : undefined}
          />
          <Button type="submit" size="lg" busy={busy && !visit} className="mt-6.5">
            {t('check')}
          </Button>
        </form>
      </Card>
      <div aria-live="polite">
        {over && visit ? (
          <Card>
            <Success
              tone={over === 'admitted' ? 'lime' : 'red'}
              icon={over === 'admitted' ? 'check' : 'none'}
              title={t(over)}
              text={visit.name}
              actions={<Button onClick={start}>{t('next')}</Button>}
            />
          </Card>
        ) : error && !visit ? (
          <Card>
            <Success
              tone="red"
              icon="alert"
              title={t('notValid')}
              text={text(error)}
              actions={
                <Button variant="outline" onClick={start}>
                  {t('next')}
                </Button>
              }
            >
              <p className="text-center font-bold text-red">{t('noEntry')}</p>
            </Success>
          </Card>
        ) : visit ? (
          <Card
            title={t('found')}
            note={t('subtitle')}
            aside={
              <Chip tone="lime">
                <Icon name="check" className="me-1 size-4" />
                {t('valid')}
              </Chip>
            }
          >
            <p className="text-2xl font-bold">{visit.name}</p>
            {visit.nameAr && (
              <p lang="ar" dir="rtl" className="text-end text-lg">
                {visit.nameAr}
              </p>
            )}
            <div className="my-4">
              <Facts
                items={[
                  [
                    t('birthDate'),
                    t('born', {
                      day: f.date(visit.birthDate),
                      age: ageOn(visit.visitDate, visit.birthDate),
                    }),
                  ],
                  [t('host'), f.dots(visit.invitedBy.fullName, visit.invitedBy.memberNo)],
                  [t('visitDate'), f.longDay(visit.visitDate)],
                  [t('reference'), visit.reference],
                ]}
              />
            </div>
            {Boolean(error) && !denying && (
              <p role="alert" className="mb-3 text-sm text-red">
                {text(error)}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Button size="lg" busy={busy && !denying} onClick={() => void finish('admitted')}>
                {t('allow')}
              </Button>
              <Button size="lg" variant="danger-outline" onClick={() => setDenying(true)}>
                {t('deny')}
              </Button>
            </div>
          </Card>
        ) : (
          <Card title={t('waiting')}>
            <Empty icon="qr" title={t('nothing')} text={t('nothingText')} />
          </Card>
        )}
      </div>
      {denying && visit && (
        <Dialog title={t('denyTitle', { name: visit.name })} onClose={() => setDenying(false)}>
          <div className="mt-4 space-y-5">
            <Choices
              label={t('reason')}
              columns=""
              value={reason}
              onChange={setReason}
              options={reasons.map((value) => ({ value, label: t(`reasons.${value}`) }))}
            />
            {reason === 'other' && (
              <TextField
                label={t('what')}
                maxLength={200}
                value={what}
                onChange={(event) => setWhat(event.target.value)}
                error={whatMissing ? t('whatMissing') : undefined}
              />
            )}
            {Boolean(error) && (
              <p role="alert" className="text-sm text-red">
                {text(error)}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button variant="danger" busy={busy} onClick={refuse}>
                {t('deny')}
              </Button>
              <Button variant="outline" onClick={() => setDenying(false)}>
                {common('cancel')}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
