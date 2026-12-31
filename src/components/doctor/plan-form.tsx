'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useRef, type ReactNode } from 'react';
import { useFieldArray, useForm, type Resolver } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Select, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { schemaResolver } from '@/lib/form';
import {
  newStep,
  newTask,
  nextStepStart,
  planField,
  planInput,
  planValues,
  type PlanValues,
} from '@/lib/plan-form';
import { useAction } from '@/lib/use-action';
import { type MedicalCase, type PlanDraft, planDraftSchema, planSchema } from '@/shared';
import { useInjuryName } from './parts';

export function PlanForm({ data, onClose }: { data: MedicalCase; onClose: () => void }) {
  const t = useTranslations('staff.plan');
  const common = useTranslations('common');
  const router = useRouter();
  const toast = useToast();
  const injuryName = useInjuryName();
  const { run, busy, error } = useAction();
  /** A draft may still have gaps. What the player gets may not. */
  const sending = useRef(false);
  const resolver: Resolver<PlanValues, unknown, PlanDraft> = (values, context, options) =>
    schemaResolver<PlanValues, PlanDraft>(
      sending.current ? planSchema : planDraftSchema,
      t('check'),
      planInput,
      planField,
    )(values, context, options);
  const injury = data.report && injuryName(data.report).toLowerCase();
  const form = useForm<PlanValues, unknown, PlanDraft>({
    resolver,
    defaultValues: planValues(
      data.draft ?? data.plan,
      data.today,
      injury ? t('defaultTitle', { injury }) : '',
    ),
  });
  const { register, control, getValues, formState } = form;
  const { errors } = formState;
  const roadmap = useFieldArray({ control, name: 'roadmap' });
  const treatment = useFieldArray({ control, name: 'treatment' });

  const submit = (toPlayer: boolean) => {
    sending.current = toPlayer;
    void form.handleSubmit(async (body) => {
      const path = `doctor/cases/${data.id}/plan`;
      const saved = await run(() =>
        toPlayer ? api('POST', `${path}/send`, { body }) : api('PUT', path, { body }),
      );
      if (!saved) return;
      toast(t(toPlayer ? 'sentDone' : 'draftSaved'));
      if (toPlayer) onClose();
      router.refresh();
    })();
  };

  const group = 'space-y-4 rounded-xl border border-border p-4';
  const remove = (label: string, onClick: () => void) => (
    <Button variant="quiet" className="px-3 text-red" aria-label={label} onClick={onClick}>
      <Icon name="trash" />
    </Button>
  );
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
    >
      <TextField
        label={t('heading')}
        maxLength={150}
        error={errors.title?.message}
        {...register('title')}
      />
      <TextArea
        rows={3}
        label={t('summary')}
        hint={t('summaryHint')}
        maxLength={2000}
        error={errors.summary?.message}
        {...register('summary')}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          type="date"
          label={t('startsOn')}
          error={errors.startsOn?.message}
          {...register('startsOn')}
        />
        <TextField
          type="date"
          label={t('returnOn')}
          error={errors.returnOn?.message}
          {...register('returnOn')}
        />
      </div>

      <Group title={t('roadmap')} className={group}>
        {roadmap.fields.map((field, index) => {
          const at = errors.roadmap?.[index];
          return (
            <div key={field.id} className="flex items-end gap-2">
              <div className="grid grow gap-3 sm:grid-cols-[2fr_1fr_1fr]">
                <TextField
                  label={t('step', { number: index + 1 })}
                  placeholder={t('stepPlaceholder')}
                  maxLength={200}
                  error={at?.title?.message}
                  {...register(`roadmap.${index}.title`)}
                />
                <TextField
                  type="date"
                  label={t('from')}
                  error={at?.from?.message}
                  {...register(`roadmap.${index}.from`)}
                />
                <TextField
                  type="date"
                  label={t('to')}
                  error={at?.to?.message}
                  {...register(`roadmap.${index}.to`)}
                />
              </div>
              {remove(t('removeStep', { number: index + 1 }), () => roadmap.remove(index))}
            </div>
          );
        })}
        <ListError message={errors.roadmap?.root?.message ?? errors.roadmap?.message} />
        {roadmap.fields.length < 6 && (
          <Button
            variant="outline"
            onClick={() => roadmap.append(newStep(nextStepStart(getValues('roadmap'))))}
          >
            <Icon name="plus" />
            {t('addStep')}
          </Button>
        )}
      </Group>

      <Group title={t('treatment')} className={group}>
        {treatment.fields.map((field, index) => {
          const at = errors.treatment?.[index];
          return (
            <div key={field.id} className="flex items-end gap-2">
              <div className="grid grow gap-3 sm:grid-cols-2">
                <TextField
                  label={t('task', { number: index + 1 })}
                  placeholder={t('taskPlaceholder')}
                  maxLength={200}
                  error={at?.title?.message}
                  {...register(`treatment.${index}.title`)}
                />
                <TextField
                  label={t('taskNote')}
                  maxLength={200}
                  error={at?.note?.message}
                  {...register(`treatment.${index}.note`)}
                />
                <Select
                  label={t('timesPerDay')}
                  error={at?.timesPerDay?.message}
                  {...register(`treatment.${index}.timesPerDay`)}
                >
                  {Array.from({ length: 10 }, (_, times) => (
                    <option key={times} value={times + 1}>
                      {t('times', { count: times + 1 })}
                    </option>
                  ))}
                </Select>
                <TextField
                  type="date"
                  label={t('unlocksOn')}
                  error={at?.unlocksOn?.message}
                  {...register(`treatment.${index}.unlocksOn`)}
                />
              </div>
              {remove(t('removeTask', { number: index + 1 }), () => treatment.remove(index))}
            </div>
          );
        })}
        <ListError message={errors.treatment?.root?.message ?? errors.treatment?.message} />
        {treatment.fields.length < 15 && (
          <Button variant="outline" onClick={() => treatment.append(newTask())}>
            <Icon name="plus" />
            {t('addTask')}
          </Button>
        )}
      </Group>

      <div className="grid gap-5 sm:grid-cols-2">
        <TextArea
          label={t('canDo')}
          hint={t('onePerLine')}
          error={errors.canDo?.message}
          {...register('canDo')}
        />
        <TextArea
          label={t('avoid')}
          hint={t('onePerLine')}
          error={errors.avoid?.message}
          {...register('avoid')}
        />
      </div>

      <Group title={t('checkUp')} className={group}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            type="date"
            label={t('day')}
            error={errors.checkUp?.day?.message}
            {...register('checkUp.day')}
          />
          <TextField type="time" label={t('time')} {...register('checkUp.time')} />
          <TextField
            label={t('place')}
            maxLength={200}
            error={errors.checkUp?.place?.message}
            {...register('checkUp.place')}
          />
          <TextField
            label={t('checkUpNote')}
            maxLength={200}
            error={errors.checkUp?.note?.message}
            {...register('checkUp.note')}
          />
        </div>
      </Group>
      <TextArea
        rows={3}
        label={t('contactIf')}
        hint={t('onePerLine')}
        error={errors.contactIf?.message}
        {...register('contactIf')}
      />

      <Failure error={error} />
      {!data.diagnosis && <Notice tone="amber">{t('diagnosisFirst')}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button size="lg" busy={busy} disabled={!data.diagnosis} onClick={() => submit(true)}>
          {t('send')}
        </Button>
        <Button type="submit" size="lg" variant="outline" busy={busy}>
          {t('saveDraft')}
        </Button>
        {data.plan && (
          <Button size="lg" variant="quiet" onClick={onClose}>
            {common('cancel')}
          </Button>
        )}
      </div>
      <p className="text-xs text-steel">{t('privacy')}</p>
    </form>
  );
}

const Group = ({
  title,
  className,
  children,
}: {
  title: string;
  className: string;
  children: ReactNode;
}) => (
  <fieldset className={className}>
    <legend className="px-1 font-bold">{title}</legend>
    {children}
  </fieldset>
);

const ListError = ({ message }: { message?: string }) =>
  message ? (
    <p role="alert" className="text-xs text-red">
      {message}
    </p>
  ) : null;
