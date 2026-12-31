import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { DemoForm } from '@/components/pay/demo-form';
import { Texts } from '@/components/texts';
import { Facts, Notice } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';

export const generateMetadata = titled('demoPay.title');

/** Stands in for the provider's own page, as long as no real provider is set. */
export default async function DemoPaymentPage({
  params,
  searchParams,
}: PageProps<'/demo-payment/[id]'>) {
  const id = idOf((await params).id);
  const key = one((await searchParams).key);
  const payment = id && key ? await services().payments.demo(id, key) : null;
  if (!payment || !key) notFound();
  const t = await getTranslations();
  const price = t('common.money', { amount: f.pounds(payment.amountPiastres) });
  return (
    <main className="grid min-h-dvh place-items-center bg-navy p-4">
      <div className="w-full max-w-md space-y-5 rounded-card bg-white p-6 shadow-dialog">
        <h1 className="text-2xl font-bold">{t('demoPay.title')}</h1>
        <Notice tone="amber">{t('demoPay.note')}</Notice>
        <Facts
          items={[
            [t('demoPay.amount'), price],
            [t('checkout.payment'), payment.description],
          ]}
        />
        <Texts area="pay">
          <DemoForm
            id={payment.id}
            secret={key}
            wallet={payment.method === 'WALLET'}
            price={price}
          />
        </Texts>
      </div>
    </main>
  );
}
