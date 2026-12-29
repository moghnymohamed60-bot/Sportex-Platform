import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { LoginForm } from '@/components/entry/login-form';
import { EntryPanel } from '@/components/entry/panel';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('entry'))('memberTitle') };
}

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const t = await getTranslations('entry');
  const { next } = await searchParams;
  return (
    <EntryPanel>
      <h1 className="text-center text-[34px] leading-tight font-bold">{t('memberTitle')}</h1>
      <p className="mt-2 mb-8 text-center text-sm text-steel">{t('memberSubtitle')}</p>
      <LoginForm next={typeof next === 'string' ? next : undefined} />
      <div className="mt-6 flex flex-col items-center text-sm font-semibold text-ink">
        <Link href="/sign-up" className="py-2 hover:underline">
          {t('signUp')}
        </Link>
        <Link href="/staff" className="py-2 hover:underline">
          {t('staffLink')} ›
        </Link>
      </div>
    </EntryPanel>
  );
}
