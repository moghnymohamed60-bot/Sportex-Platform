import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/ui/logo';
import { HOME } from '@/lib/areas';
import { viewer } from '@/server/page';
import { ToLogin } from '@/components/entry/to-login';

/** The splash. Somebody who is logged in goes straight to their own area. */
export default async function SplashPage() {
  const actor = await viewer();
  if (actor) redirect(HOME[actor.role]);
  const t = await getTranslations('entry');
  return (
    <main className="on-navy grid min-h-dvh place-items-center bg-navy px-6 text-white">
      <div className="flex flex-col items-center gap-10">
        <h1 className="animate-[splash_0.8s_ease-out]">
          <Logo on="navy" tagline className="text-5xl sm:text-7xl" />
        </h1>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center px-4 font-bold text-lime underline-offset-4 hover:underline"
        >
          {t('enter')}
        </Link>
      </div>
      <ToLogin />
    </main>
  );
}
