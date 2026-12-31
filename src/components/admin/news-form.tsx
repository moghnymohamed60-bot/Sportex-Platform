'use client';
import { useTranslations } from 'next-intl';
import { TextArea, TextField } from '@/components/ui/field';
import { Card, Notice } from '@/components/ui/parts';
import { optional } from '@/lib/form';
import { type PostedNews, postNewsSchema } from '@/shared';
import { SaveForm, useSave } from './save-form';

export function NewsForm({ today }: { today: string }) {
  const t = useTranslations('staff.news');
  const values = {
    title: '',
    body: '',
    tag: '',
    eventDay: '',
    eventTime: '',
    eventPlace: '',
  };
  const { form, errors, send } = useSave({
    schema: postNewsSchema,
    values,
    toInput: (typed) => ({
      title: typed.title,
      body: typed.body,
      tag: optional(typed.tag),
      eventDay: optional(typed.eventDay),
      eventTime: optional(typed.eventTime),
      eventPlace: optional(typed.eventPlace),
    }),
    path: 'admin/announcements',
    done: (answer) => t('posted', { count: (answer as PostedNews).told }),
    then: () => form.reset(values),
  });
  const { register } = form;
  return (
    <Card title={t('new')}>
      <SaveForm send={send} label={t('publish')} size="lg">
        <TextField
          maxLength={150}
          label={t('heading')}
          error={errors.title?.message}
          {...register('title')}
        />
        <TextArea
          rows={6}
          maxLength={5000}
          label={t('message')}
          error={errors.body?.message}
          {...register('body')}
        />
        <TextField
          maxLength={30}
          label={t('tag')}
          hint={t('tagHint')}
          error={errors.tag?.message}
          {...register('tag')}
        />
        <fieldset className="space-y-4 rounded-xl border border-border p-4">
          <legend className="px-1 text-sm font-semibold">{t('event')}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              type="date"
              min={today}
              label={t('eventDay')}
              error={errors.eventDay?.message}
              {...register('eventDay')}
            />
            <TextField
              type="time"
              label={t('eventTime')}
              error={errors.eventTime?.message}
              {...register('eventTime')}
            />
          </div>
          <TextField
            maxLength={100}
            label={t('eventPlace')}
            error={errors.eventPlace?.message}
            {...register('eventPlace')}
          />
        </fieldset>
        <Notice>{t('audience')}</Notice>
      </SaveForm>
    </Card>
  );
}
