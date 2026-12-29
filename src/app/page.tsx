import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { prismaClient } from '@/server/db';

/** Phase 1 only: shows that the app reads the database. The splash and login replace it. */
export default async function StartPage() {
  await connection();
  const t = await getTranslations();
  const [members, courts, trips] = await Promise.all([
    prismaClient().member.count(),
    prismaClient().court.count(),
    prismaClient().trip.count(),
  ]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-3 px-6">
      <h1 className="text-4xl font-bold">{t('app.name')}</h1>
      <p className="text-xl">{t('app.slogan')}</p>
      <p className="rounded-card border border-border bg-white p-5 text-steel shadow-card">
        {members ? t('start.status', { members, courts, trips }) : t('start.empty')}
      </p>
    </main>
  );
}
