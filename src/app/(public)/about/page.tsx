import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/ui/button';
import { Card, Facts, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { version } from '../../../../package.json';

export const generateMetadata = titled('about.title');

export default async function AboutPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHead title={t('about.title')} />
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Card title={t('app.slogan')}>
          <p className="max-w-prose leading-relaxed text-steel">{t('about.text')}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/privacy" variant="outline">
              {t('privacy.title')}
            </ButtonLink>
            <ButtonLink href="/credits" variant="outline">
              {t('entry.credits')}
            </ButtonLink>
          </div>
        </Card>
        <Card>
          <Facts
            items={[
              [t('about.service'), version],
              [t('about.madeIn'), t('about.place')],
              [t('about.for'), t('about.audience')],
              [t('about.contact'), t('news.author')],
            ]}
          />
        </Card>
      </div>
    </>
  );
}
