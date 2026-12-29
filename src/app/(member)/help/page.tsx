import { getTranslations } from 'next-intl/server';
import { Icon } from '@/components/ui/icon';
import { LinkCard, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('help.title');
const questions = ['password', 'details', 'schedule', 'calendar', 'delete'] as const;

export default async function HelpPage() {
  await requireRole('MEMBER');
  const t = await getTranslations();
  return (
    <>
      <PageHead
        trail={[{ label: t('settings.title'), href: '/settings' }]}
        title={t('help.title')}
        subtitle={t('help.subtitle')}
      />
      <div className="mb-5 divide-y divide-border rounded-card border border-border bg-white shadow-card">
        {questions.map((key) => (
          <details key={key} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 font-semibold sm:px-6 [&::-webkit-details-marker]:hidden">
              {t(`help.${key}.question`)}
              <Icon
                name="chevron"
                className="size-5 rotate-90 text-steel transition-transform group-open:-rotate-90"
              />
            </summary>
            <p className="max-w-prose px-5 pb-5 text-steel sm:px-6">{t(`help.${key}.answer`)}</p>
          </details>
        ))}
      </div>
      <LinkCard
        href="/contact"
        icon="chat"
        title={t('contact.title')}
        text={t('contact.subtitle')}
      />
    </>
  );
}
