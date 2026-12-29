import { useTranslations } from 'next-intl';
import { type Resolver, useForm } from 'react-hook-form';
import { newPasswordSchema } from '@/shared';

interface Values {
  password: string;
  confirm: string;
}

export function useNewPassword() {
  const t = useTranslations('password');
  const resolver: Resolver<Values, unknown, { password: string }> = ({ password, confirm }) => {
    const errors: Record<string, { type: string; message: string }> = {};
    if (!newPasswordSchema.safeParse(password).success) {
      errors.password = { type: 'weak', message: t('weak') };
    } else if (password !== confirm) {
      errors.confirm = { type: 'mismatch', message: t('mismatch') };
    }
    if (Object.keys(errors).length) return { values: {} as Record<string, never>, errors };
    return { values: { password }, errors: {} };
  };
  return useForm<Values, unknown, { password: string }>({
    defaultValues: { password: '', confirm: '' },
    resolver,
  });
}
