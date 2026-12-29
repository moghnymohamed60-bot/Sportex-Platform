import { getTranslations } from 'next-intl/server';
import { PhotoForm } from '@/components/member/photo-form';
import { Avatar, Card, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('photo.title');

export default async function PhotoPage() {
  const actor = await requireRole('MEMBER');
  const [t, profile] = await Promise.all([getTranslations(), services().account.profile(actor)]);
  return (
    <>
      <PageHead
        trail={[{ label: t('profile.title'), href: '/profile' }]}
        title={t('photo.title')}
        subtitle={t('photo.text')}
      />
      <Card className="flex flex-wrap items-center gap-6">
        <Avatar
          name={profile.fullName}
          photo={profile.photoUrl}
          tone="navy"
          className="size-36 border-4 border-lime text-5xl"
        />
        <PhotoForm has={Boolean(profile.photoUrl)} />
      </Card>
    </>
  );
}
