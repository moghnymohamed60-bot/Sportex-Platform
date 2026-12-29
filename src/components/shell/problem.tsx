'use client';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, Empty } from '@/components/ui/parts';

/** What a page shows when it could not be loaded. */
export function Problem({ retry }: { retry: () => void }) {
  const t = useTranslations();
  return (
    <Card className="mt-6">
      <Empty icon="alert" title={t('states.error.title')} text={t('states.error.message')}>
        <Button onClick={retry}>{t('common.retry')}</Button>
      </Empty>
    </Card>
  );
}
