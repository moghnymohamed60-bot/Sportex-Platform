import { getTranslations } from 'next-intl/server';
import { buttonClass } from '@/components/ui/button';
import { Card, Facts, Notice, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('contact.title');

export default async function ContactPage() {
  const actor = await requireRole('MEMBER');
  const [t, club] = await Promise.all([getTranslations(), services().account.club(actor)]);
  return (
    <>
      <PageHead
        trail={[{ label: t('settings.title'), href: '/settings' }]}
        title={t('contact.title')}
        subtitle={t('contact.subtitle')}
      />
      <Card title={club.name} note={t('contact.text')}>
        {club.email || club.phone ? (
          <>
            <Facts
              items={[
                [t('fields.email'), club.email],
                [t('invite.phone'), club.phone && <span dir="ltr">{club.phone}</span>],
              ]}
            />
            <div className="mt-5 flex flex-wrap gap-3">
              {club.email && (
                <a href={`mailto:${club.email}`} className={buttonClass()}>
                  {t('contact.email')}
                </a>
              )}
              {club.phone && (
                <a
                  href={`tel:${club.phone.replace(/[^+\d]/g, '')}`}
                  className={buttonClass('outline')}
                >
                  {t('contact.call')}
                </a>
              )}
            </div>
          </>
        ) : (
          <Notice>{t('contact.none')}</Notice>
        )}
      </Card>
    </>
  );
}
