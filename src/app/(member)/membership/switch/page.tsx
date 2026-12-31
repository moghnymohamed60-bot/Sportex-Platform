import { getTranslations } from 'next-intl/server';
import { SwitchForm } from '@/components/membership/switch-form';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, Facts, Notice, PageHead, Success } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { documentTypes } from '@/shared';

export const generateMetadata = titled('switch.title');

export default async function SwitchPage() {
  const actor = await requireRole('MEMBER');
  const [t, state] = await Promise.all([getTranslations(), services().switches.state(actor)]);
  const { request } = state;
  if (request?.status === 'PENDING') {
    return (
      <Success
        title={t('switch.submittedTitle')}
        text={t('switch.sent')}
        actions={
          <>
            <ButtonLink href="/membership" size="lg">
              {t('switch.toMembership')}
            </ButtonLink>
            <ButtonLink href="/services" size="lg" variant="outline">
              {t('switch.toServices')}
            </ButtonLink>
          </>
        }
      >
        <Card
          title={t('switch.box')}
          note={t('switch.reference', { reference: request.reference })}
          aside={<Chip tone="amber">{t('switch.review')}</Chip>}
        >
          <Facts
            items={[
              [t('family.name'), state.fullName],
              [t('family.number'), state.memberNo],
              [
                t('switch.docs'),
                t('switch.docsValue', { count: request.documents, total: documentTypes.length }),
              ],
              [t('switch.submitted'), f.moment(request.submittedAt)],
            ]}
          />
          <div className="mt-4">
            <Notice>{t('switch.notice')}</Notice>
          </div>
        </Card>
      </Success>
    );
  }
  const closed = state.type === 'MAIN' ? 'main' : state.canSwitch ? null : 'young';
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('membership.title'), href: '/membership' },
        ]}
        title={t('switch.title')}
        subtitle={t('switch.subtitle')}
      />
      {closed ? (
        <Card>
          <Empty
            icon={closed === 'main' ? 'star' : 'lock'}
            title={t(`switch.${closed}.title`)}
            text={t(`switch.${closed}.text`)}
          >
            <ButtonLink href="/membership">{t('switch.toMembership')}</ButtonLink>
          </Empty>
        </Card>
      ) : (
        <>
          {request?.status === 'REJECTED' && (
            <div className="mb-5">
              <Notice tone="red">
                <p className="font-bold">{t('switch.rejected')}</p>
                {request.note && <p>{request.note}</p>}
              </Notice>
            </div>
          )}
          <SwitchForm documents={state.documents} type={state.type} />
        </>
      )}
    </>
  );
}
