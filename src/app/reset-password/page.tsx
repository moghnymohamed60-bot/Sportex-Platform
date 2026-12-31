import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EntryCard } from '@/components/entry/panel';
import { ResetPassword } from '@/components/entry/reset';
import { Texts } from '@/components/texts';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('reset'))('newTitle') };
}

/** Opens from the email, also in a browser where somebody is logged in. */
export default async function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  const { token } = await searchParams;
  return (
    <EntryCard>
      <Texts area="entry">
        <ResetPassword token={typeof token === 'string' ? token : ''} />
      </Texts>
    </EntryCard>
  );
}
