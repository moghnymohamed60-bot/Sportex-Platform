import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EntryCard } from '@/components/entry/panel';
import { ForgotPassword } from '@/components/entry/reset';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('reset'))('forgotTitle') };
}

export default function ForgotPasswordPage() {
  return (
    <EntryCard>
      <ForgotPassword />
    </EntryCard>
  );
}
