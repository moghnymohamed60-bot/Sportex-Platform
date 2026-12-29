import type { Metadata } from 'next';
import { Cairo } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { connection } from 'next/server';
import { getLocale, getTranslations } from 'next-intl/server';
import { ToastProvider } from '@/components/ui/toast';
import './globals.css';

const cairo = Cairo({ subsets: ['latin', 'arabic'], variable: '--font-cairo' });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('app');
  return {
    title: { default: `${t('name')} | ${t('slogan')}`, template: `%s | ${t('name')}` },
    description: t('description'),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Each answer has its own nonce for scripts, so no page can be stored in advance.
  await connection();
  const locale = await getLocale();
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} className={cairo.variable}>
      <body>
        <NextIntlClientProvider>
          <ToastProvider>{children}</ToastProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
