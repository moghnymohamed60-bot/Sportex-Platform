import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { SettingSwitches } from '@/components/settings-form';
import { buttonClass } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Card, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('settings.title');

export default async function SettingsPage() {
  const actor = await requireRole('MEMBER');
  const [t, settings] = await Promise.all([getTranslations(), services().account.settings(actor)]);
  const row = (href: string, label: string, text?: string) => (
    <Link
      href={href}
      className="flex min-h-14 items-center justify-between gap-4 rounded-lg py-2 hover:text-ink"
    >
      <span>
        <span className="block font-semibold">{label}</span>
        {text && <span className="block text-xs text-steel">{text}</span>}
      </span>
      <Icon name="chevron" className="size-5 text-steel" />
    </Link>
  );
  return (
    <>
      <PageHead
        trail={[{ label: t('profile.title'), href: '/profile' }]}
        title={t('settings.title')}
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title={t('settings.notifications')}>
          <SettingSwitches
            settings={settings}
            names={['notifyTraining', 'notifyNews', 'notifyPayments']}
          />
        </Card>
        <Card title={t('settings.security')}>
          <div className="divide-y divide-border">
            {row(
              '/change-password',
              t('settings.changePassword'),
              t('settings.changePasswordText'),
            )}
            <SettingSwitches settings={settings} names={['twoStep']} />
          </div>
        </Card>
        <Card title={t('settings.preferences')}>
          <div className="divide-y divide-border">
            <p className="flex min-h-14 items-center justify-between gap-4 py-2">
              <span className="font-semibold">{t('settings.language')}</span>
              <span className="text-steel">{t('settings.languageValue')}</span>
            </p>
            <div className="flex min-h-14 items-center justify-between gap-4 py-2">
              <p>
                <span className="block font-semibold">{t('settings.calendar')}</span>
                <span className="block text-xs text-steel">{t('settings.calendarText')}</span>
              </p>
              <a href="/schedule/calendar.ics" download className={buttonClass('soft')}>
                {t('settings.download')}
              </a>
            </div>
          </div>
        </Card>
        <Card title={t('settings.support')}>
          <div className="divide-y divide-border">
            {row('/profile/photo', t('photo.title'), t('settings.photoText'))}
            {row('/my-data', t('settings.myData'), t('myData.subtitle'))}
            {row('/help', t('settings.help'), t('settings.helpText'))}
            {row('/contact', t('settings.contact'), t('contact.subtitle'))}
            {row('/privacy', t('settings.privacy'))}
            {row('/about', t('about.title'), t('profile.aboutText'))}
          </div>
        </Card>
      </div>
    </>
  );
}
