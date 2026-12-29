import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Card, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';

export const generateMetadata = titled('privacy.title');
const points = ['collect', 'use', 'access', 'rights', 'contact'] as const;

export default async function PrivacyPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHead title={t('privacy.title')} subtitle={t('privacy.subtitle')} />
      <Card>
        <ul className="space-y-4">
          {points.map((point) => (
            <li key={point} className="flex gap-3">
              <Icon name="shield" className="mt-0.5 size-5 text-ink" />
              {t(`privacy.points.${point}`)}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3 border-t border-border pt-5">
          <ButtonLink href="/my-data">{t('myData.title')}</ButtonLink>
          <ButtonLink href="/contact" variant="outline">
            {t('privacy.ask')}
          </ButtonLink>
        </div>
      </Card>
    </>
  );
}
