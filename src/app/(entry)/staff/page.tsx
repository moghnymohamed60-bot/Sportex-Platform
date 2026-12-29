import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { LoginForm } from '@/components/entry/login-form';
import { EntryCard } from '@/components/entry/panel';
import { cx } from '@/lib/cx';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('entry'))('staffTitle') };
}

const roles = [
  ['admin', 'bg-mist'],
  ['coach', 'bg-blue'],
  ['doctor', 'bg-lime'],
] as const;

export default async function StaffLoginPage() {
  const t = await getTranslations('entry');
  return (
    <EntryCard
      top={
        <>
          <h1 className="mt-8 text-[28px] font-bold">{t('staffTitle')}</h1>
          <p className="text-sm text-mist">{t('staffSubtitle')}</p>
          {/* Who works here. The account decides the role, so these are not buttons. */}
          <ul
            aria-label={t('staffAccess')}
            className="mt-6 hidden w-full max-w-[720px] gap-3 sm:grid sm:grid-cols-3"
          >
            {roles.map(([role, bar]) => (
              <li
                key={role}
                className="flex items-center gap-4 rounded-2xl border border-navy-line bg-navy-soft px-4 py-5"
              >
                <span aria-hidden className={cx('h-11 w-1.5 rounded-full', bar)} />
                <span>
                  <span className="block font-bold">{t(`roles.${role}.title`)}</span>
                  <span className="block text-xs text-mist">{t(`roles.${role}.text`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      }
    >
      <h2 className="mb-5 text-xl font-bold">{t('staffForm')}</h2>
      <LoginForm staff />
      <p className="mt-5 text-center text-xs text-steel">{t('staffNote')}</p>
      <p className="mt-2 text-center">
        <Link
          href="/login"
          className="inline-block py-2 text-sm font-semibold text-ink hover:underline"
        >
          ‹ {t('memberLink')}
        </Link>
      </p>
    </EntryCard>
  );
}
