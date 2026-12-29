import { useTranslations } from 'next-intl';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty } from '@/components/ui/parts';

export function Missing() {
  const t = useTranslations('common');
  return (
    <Card className="mt-6">
      <Empty icon="search" title={t('notFound')} text={t('notFoundText')}>
        <ButtonLink href="/">{t('toStart')}</ButtonLink>
      </Empty>
    </Card>
  );
}
