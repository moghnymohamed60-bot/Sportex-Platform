import { getTranslations } from 'next-intl/server';
import { ChangePassword } from '@/components/change-password';
import { SettingSwitches } from '@/components/settings-form';
import { Card, Facts, PageHead } from '@/components/ui/parts';
import { HOME } from '@/lib/areas';
import { personOf } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { Role } from '@/shared';

/** The account of someone who works for the club. Every staff area has this page. */
export async function StaffSettings({ role }: { role: Role }) {
  const actor = await requireRole(role);
  const [t, person, settings] = await Promise.all([
    getTranslations(),
    personOf(actor.userId),
    services().account.settings(actor),
  ]);
  const home = HOME[role];
  return (
    <>
      <PageHead
        trail={[{ label: t(`roles.${role}`), href: home }]}
        title={t('staff.settings.title')}
        subtitle={t('staff.settings.subtitle')}
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Card title={t('staff.settings.account')} note={t('staff.settings.changeText')}>
            <Facts
              items={[
                [t('fields.fullName'), person.fullName],
                [t('staff.settings.number'), person.staffNo],
                [t('staff.settings.email'), person.email],
                [t('staff.settings.club'), person.club.name],
              ]}
            />
          </Card>
          <Card title={t('settings.security')}>
            <SettingSwitches settings={settings} names={['twoStep']} />
          </Card>
        </div>
        <Card title={t('changePassword.title')} note={t('changePassword.subtitle')}>
          <ChangePassword back={`${home}/settings`} />
        </Card>
      </div>
    </>
  );
}
