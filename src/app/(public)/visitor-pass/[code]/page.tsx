import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PassCard } from '@/components/visitors/pass-card';
import { Card, Empty } from '@/components/ui/parts';
import { PrintButton } from '@/components/ui/print-button';
import { services } from '@/server/app';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pass');
  // The address holds the pass itself, so it must not travel to other sites or search engines.
  return { title: t('title'), robots: { index: false }, referrer: 'no-referrer' };
}

/** What the visitor sees behind the shared link, without an account. */
export default async function SharedPassPage({ params }: PageProps<'/visitor-pass/[code]'>) {
  const pass = await services().visitors.shared(decodeURIComponent((await params).code));
  const t = await getTranslations();
  if (!pass) {
    return (
      <Card>
        <Empty icon="qr" title={t('pass.gone')} text={t('pass.goneText')} />
      </Card>
    );
  }
  return (
    <>
      <h1 className="mb-5 text-center text-2xl font-bold">{t('pass.title')}</h1>
      <PassCard {...pass} visitDate={pass.visitDay} />
      <div className="mt-5 text-center print:hidden">
        <PrintButton size="lg">{t('common.print')}</PrintButton>
      </div>
    </>
  );
}
