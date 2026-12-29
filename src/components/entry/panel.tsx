import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Photo } from '@/components/photo';
import { Icon } from '@/components/ui/icon';
import { Logo } from '@/components/ui/logo';

const benefits = ['book', 'manage', 'invite'] as const;

/** The photo with the promise on one side, the form on the other. */
export function EntryPanel({ children }: { children: ReactNode }) {
  const t = useTranslations('entry');
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[760fr_680fr]">
      <aside className="on-navy relative isolate hidden overflow-hidden bg-navy text-white lg:block">
        <Photo
          id="hero-login-portrait"
          sizes="53vw"
          loading="preload"
          className="absolute inset-0 -z-10 size-full"
        />
        <div className="absolute inset-0 -z-10 bg-navy/75" />
        <div className="flex h-full flex-col px-20 py-16">
          <Logo on="navy" className="text-[40px]" />
          <div className="my-auto flex flex-col items-center text-center">
            <p className="text-4xl font-bold">{t('welcome')}</p>
            <ul className="mt-6 space-y-3">
              {benefits.map((key) => (
                <li key={key} className="flex items-center justify-center gap-2">
                  <Icon name="check" className="size-5 text-lime" />
                  {t(`benefits.${key}`)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:py-12">
        <div className="mx-auto w-full max-w-[480px] grow">
          <div className="mb-8 flex justify-center">
            <Logo on="white" className="text-[32px]" />
          </div>
          {children}
        </div>
        <Copyright className="text-steel" />
      </main>
    </div>
  );
}

function Copyright({ className }: { className: string }) {
  const t = useTranslations('entry');
  return (
    <p className={`mt-10 text-center text-xs ${className}`}>
      {t('copyright')} •{' '}
      <Link href="/credits" className="inline-block py-2 underline underline-offset-2">
        {t('credits')}
      </Link>
    </p>
  );
}

/** A white card in the middle of a navy page. */
export function EntryCard({ children, top }: { children: ReactNode; top?: ReactNode }) {
  return (
    <main className="on-navy relative isolate flex min-h-dvh flex-col items-center overflow-hidden bg-navy px-4 py-8 text-white">
      <span aria-hidden className="absolute inset-x-0 top-0 grid h-1.5 grid-cols-3">
        <span className="bg-blue" />
        <span className="bg-lime" />
        <span className="bg-blue" />
      </span>
      <span
        aria-hidden
        className="absolute -end-24 top-0 -z-10 size-72 rotate-45 bg-blue/20 max-md:hidden"
      />
      <span
        aria-hidden
        className="absolute -start-40 bottom-0 -z-10 size-72 rotate-45 bg-blue/20 max-md:hidden"
      />
      <Logo on="navy" tagline className="mt-2 text-[42px]" />
      {top}
      <div className="mt-6 w-full max-w-[500px] rounded-2xl bg-white p-6 text-navy sm:p-9 [&_:focus-visible]:outline-blue">
        {children}
      </div>
      <Copyright className="text-mist" />
    </main>
  );
}
