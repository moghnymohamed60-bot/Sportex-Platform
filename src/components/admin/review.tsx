'use client';
import { useTranslations } from 'next-intl';
import { ActionButton } from '@/components/ui/action';
import type { ButtonProps } from '@/components/ui/button';
import { TextArea } from '@/components/ui/field';
import { reviewSchema } from '@/shared';
import { DialogButton, SaveForm, useSave } from './save-form';

/** Yes, or no with a reason that the member reads. */
export function Review({
  path,
  name,
  approved,
  refused,
  approve,
  confirm,
  blocked,
  size,
}: {
  path: string;
  /** What the answer is about, for people who can't see the row. */
  name: string;
  approved: string;
  refused: string;
  /** Another word for "Approve". */
  approve?: string;
  confirm?: { title: string; text: string };
  /** Why it can't be approved now. */
  blocked?: boolean;
  size?: ButtonProps['size'];
}) {
  const t = useTranslations('staff.review');
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton
        said
        path={path}
        body={{ approve: true }}
        done={approved}
        size={size}
        disabled={blocked}
        confirm={confirm && { ...confirm, yes: approve ?? t('approve'), no: t('back') }}
        aria-label={approve ? undefined : t('approveOne', { name })}
      >
        {approve ?? t('approve')}
      </ActionButton>
      <DialogButton
        variant="danger-outline"
        size={size}
        title={t('refuseOne', { name })}
        label={t('refuse')}
        aria-label={t('refuseOne', { name })}
        form={(close) => <Reason path={path} done={refused} close={close} />}
      />
    </div>
  );
}

function Reason({ path, done, close }: { path: string; done: string; close: () => void }) {
  const t = useTranslations('staff.review');
  const { form, errors, send } = useSave({
    schema: reviewSchema,
    values: { note: '' },
    toInput: ({ note }: { note: string }) => ({ approve: false, note }),
    path,
    done,
    then: close,
  });
  return (
    <SaveForm send={send} label={t('refuse')} cancel={close}>
      <TextArea
        rows={3}
        maxLength={500}
        label={t('reason')}
        hint={t('reasonHint')}
        error={errors.note && t('reasonMissing')}
        {...form.register('note')}
      />
    </SaveForm>
  );
}
