import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Frame, WIDTH } from '@/components/shell/frame';
import { ButtonLink } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { cx } from '@/lib/cx';

/** Pages that everybody may read, logged in or not. */
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations();
  return (
    <Frame
      header={
        <header className="border-b border-border bg-white">
          <div className={cx(WIDTH, 'flex h-18 items-center justify-between')}>
            <Link href="/" aria-label={t('shell.start')} className="rounded-lg py-2">
              <Logo on="white" className="text-[22px] sm:text-2xl" />
            </Link>
            <ButtonLink href="/" variant="outline">
              {t('common.toStart')}
            </ButtonLink>
          </div>
        </header>
      }
    >
      {children}
    </Frame>
  );
}
