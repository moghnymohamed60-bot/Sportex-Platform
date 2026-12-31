'use client';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { z } from 'zod';
import { TextArea } from '@/components/ui/field';
import { clubCancelBookingSchema, rejectRequestSchema } from '@/shared';
import { DialogButton, SaveForm, useSave } from './save-form';

const schemas = { booking: clubCancelBookingSchema, equipment: rejectRequestSchema };

interface Props {
  kind: keyof typeof schemas;
  path: string;
  title: string;
  text?: ReactNode;
  /** Above the field. */
  reason: string;
  yes: string;
  done: string;
}

/** Says no to somebody, with the reason that they read. */
export function ReasonButton({ label, ...props }: Props & { label: string }) {
  return (
    <DialogButton
      variant="danger-outline"
      title={props.title}
      label={label}
      aria-label={props.title}
      form={(close) => <ReasonForm {...props} close={close} />}
    />
  );
}

function ReasonForm({ kind, path, text, reason, yes, done, close }: Props & { close: () => void }) {
  const t = useTranslations('staff.review');
  const schema: z.ZodType<{ reason: string }, unknown> = schemas[kind];
  const { form, errors, send } = useSave({
    schema,
    values: { reason: '' },
    path,
    done,
    then: close,
  });
  return (
    <SaveForm send={send} label={yes} cancel={close}>
      {text && <p className="text-sm text-steel">{text}</p>}
      <TextArea
        rows={3}
        maxLength={200}
        label={reason}
        error={errors.reason && t('reasonShort')}
        {...form.register('reason')}
      />
    </SaveForm>
  );
}
