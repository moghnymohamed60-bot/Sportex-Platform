import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/button';
import { PageHead, Tabs } from '@/components/ui/parts';

/** The title and the two reports of the office. */
export function ReportHead({
  current,
  children,
}: {
  current: 'ACTIVITY' | 'FINANCE';
  children?: React.ReactNode;
}) {
  const t = useTranslations('admin.reports');
  const all = useTranslations();
  const finance = current === 'FINANCE';
  return (
    <>
      <PageHead
        trail={[
          { label: all('staff.admin.trail'), href: '/admin' },
          ...(finance ? [{ label: t('title'), href: '/admin/reports' }] : []),
        ]}
        title={all(finance ? 'admin.finance.title' : 'admin.reports.title')}
        subtitle={all(finance ? 'admin.finance.subtitle' : 'admin.reports.subtitle')}
      >
        {children}
      </PageHead>
      <Tabs
        label={t('tabs.label')}
        current={current}
        items={[
          { key: 'ACTIVITY', label: t('tabs.ACTIVITY'), href: '/admin/reports' },
          { key: 'FINANCE', label: t('tabs.FINANCE'), href: '/admin/reports/finance' },
        ]}
      />
    </>
  );
}

/** Plain links, because a file is not a page that the router can show. */
export function FileLinks({ path, query }: { path: string; query: string }) {
  const t = useTranslations('admin.reports');
  return (['xlsx', 'pdf'] as const).map((kind) => (
    <a
      key={kind}
      href={`${path}/${kind}?${query}`}
      download
      className={buttonClass(kind === 'xlsx' ? 'primary' : 'outline', 'lg', 'print:hidden')}
    >
      <span className="sr-only">{t('download')}: </span>
      {t(kind === 'xlsx' ? 'excel' : 'pdf')}
    </a>
  ));
}
