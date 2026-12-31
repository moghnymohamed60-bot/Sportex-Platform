'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { TextArea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { schemaResolver } from '@/lib/form';
import { useAction } from '@/lib/use-action';
import { answerSchema } from '@/shared';

export function AnswerForm({ id, name }: { id: string; name: string }) {
  const t = useTranslations('staff.questions');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const form = useForm<{ answer: string }>({
    defaultValues: { answer: '' },
    resolver: schemaResolver<{ answer: string }, { answer: string }>(answerSchema, t('check')),
  });
  return (
    <form
      method="post"
      noValidate
      className="space-y-3"
      onSubmit={form.handleSubmit(async (body) => {
        if (!(await run(() => api('POST', `doctor/questions/${id}/answer`, { body })))) return;
        toast(t('sent', { name }));
        router.refresh();
      })}
    >
      <TextArea
        rows={3}
        maxLength={2000}
        label={t('answer')}
        error={form.formState.errors.answer?.message}
        {...form.register('answer')}
      />
      <Failure error={error} />
      <Button type="submit" busy={busy}>
        {t('send')}
      </Button>
    </form>
  );
}
