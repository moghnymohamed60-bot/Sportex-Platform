import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EntryPanel } from '@/components/entry/panel';
import { SignUp } from '@/components/entry/sign-up';
import { services } from '@/server/app';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('signup'))('title') };
}

export default async function SignUpPage() {
  return (
    <EntryPanel>
      <SignUp clubs={await services().signup.clubs()} />
    </EntryPanel>
  );
}
