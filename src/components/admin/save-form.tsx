'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { useForm, type DefaultValues, type FieldValues } from 'react-hook-form';
import type { z } from 'zod';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Failure } from '@/components/ui/failure';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { schemaResolver } from '@/lib/form';
import { useAction } from '@/lib/use-action';

/** A form that sends one request and then loads the page's data again. */
export function useSave<Values extends FieldValues, Input>({
  schema,
  values,
  toInput,
  fieldOf,
  method = 'POST',
  path,
  done,
  then,
}: {
  schema: z.ZodType<Input, unknown>;
  values: DefaultValues<Values>;
  toInput?: (values: Values) => unknown;
  fieldOf?: (path: string) => string;
  method?: 'POST' | 'PUT';
  path: string;
  /** Said when it worked. */
  done: string | ((answer: unknown) => string);
  then?: (answer: unknown) => void;
}) {
  const t = useTranslations('staff.form');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const form = useForm<Values, unknown, Input>({
    defaultValues: values,
    resolver: schemaResolver<Values, Input>(schema, t('check'), toInput, fieldOf),
  });
  const submit = form.handleSubmit(async (body) => {
    const result = await run(() => api(method, path, { body }));
    if (!result) return;
    toast(typeof done === 'string' ? done : done(result.data));
    then?.(result.data);
    router.refresh();
  });
  return { form, errors: form.formState.errors, send: { submit, busy, error } };
}

/** The fields, what went wrong and the button. */
export function SaveForm({
  send: { submit, busy, error },
  label,
  cancel,
  size,
  children,
  ...props
}: Omit<ComponentProps<'form'>, 'onSubmit'> & {
  send: { submit: ComponentProps<'form'>['onSubmit']; busy: boolean; error: unknown };
  label: string;
  cancel?: () => void;
  size?: ButtonProps['size'];
}) {
  const t = useTranslations('common');
  return (
    <form method="post" noValidate onSubmit={submit} className="space-y-5" {...props}>
      {children}
      <Failure error={error} said />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={busy} size={size} className={size ? 'w-full' : ''}>
          {label}
        </Button>
        {cancel && (
          <Button variant="outline" onClick={cancel}>
            {t('cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

/** A button that opens a form over the page. */
export function DialogButton({
  title,
  label,
  form,
  ...props
}: Omit<ButtonProps, 'children' | 'form'> & {
  title: string;
  label: ReactNode;
  form: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button {...props} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && (
        <Dialog title={title} onClose={close}>
          <div className="mt-4">{form(close)}</div>
        </Dialog>
      )}
    </>
  );
}
