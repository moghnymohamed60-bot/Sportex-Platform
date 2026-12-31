'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { TextArea } from '@/components/ui/field';
import { Card } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { askDoctorSchema, type CaseQuestion } from '@/shared';

const quick = ['school', 'swim', 'bandage', 'worse'] as const;

/** Questions to the doctor with the answers. `start` is what is already written in the field. */
export function Questions({
  planId,
  doctor,
  questions,
  start = '',
}: {
  planId: string;
  doctor: string;
  questions: CaseQuestion[];
  start?: string;
}) {
  const t = useTranslations('recovery');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const [text, setText] = useState(start);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (start) field.current?.focus();
  }, [start]);
  const valid = askDoctorSchema.safeParse({ question: text }).success;
  return (
    <Card title={t('ask')} note={t('askText', { doctor })}>
      {questions.length > 0 && (
        <ul className="mb-5 space-y-4">
          {questions.map((item) => (
            <li key={item.id} className="space-y-2 text-sm">
              <div className="ms-8 rounded-xl bg-tint px-4 py-3">
                <p>{item.question}</p>
                <p className="mt-1 text-xs text-slate">
                  {t('answerBy', { name: item.askedBy, at: f.moment(item.askedAt) })}
                </p>
              </div>
              {item.answer ? (
                <div className="me-8 rounded-xl bg-bg px-4 py-3">
                  <p>{item.answer}</p>
                  <p className="mt-1 text-xs text-slate">
                    {t('answerBy', {
                      name: item.answeredBy ?? doctor,
                      at: item.answeredAt ? f.moment(item.answeredAt) : '',
                    })}
                  </p>
                </div>
              ) : (
                <p className="ms-8 text-xs text-steel">{t('waitingAnswer')}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        method="post"
        className="space-y-4 print:hidden"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!valid) return;
          const sent = await run(() =>
            api('POST', `recovery/plans/${planId}/questions`, { body: { question: text } }),
          );
          if (!sent) return;
          setText('');
          toast(t('asked', { doctor }));
          router.refresh();
        }}
      >
        <div className="flex flex-wrap gap-2">
          {quick.map((key) => (
            <Button key={key} variant="soft" onClick={() => setText(t(`quick.${key}`))}>
              {t(`quick.${key}`)}
            </Button>
          ))}
        </div>
        <TextArea
          ref={field}
          label={t('write')}
          hideLabel
          placeholder={t('write')}
          rows={3}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Failure error={error} />
        <Button type="submit" busy={busy} disabled={!valid}>
          {t('send')}
        </Button>
      </form>
    </Card>
  );
}
