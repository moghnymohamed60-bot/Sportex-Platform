import { useTranslations } from 'next-intl';
import { Logo } from '@/components/ui/logo';
import { Facts } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { Qr } from './qr';

/** The invitation that is shown at the gate, on a screen or on paper. */
export function PassCard({
  code,
  name,
  nameAr,
  visitDate,
  birthDate,
  invitedBy,
  club,
}: {
  code: string;
  name: string;
  nameAr: string | null;
  visitDate: string;
  birthDate?: string;
  invitedBy: string;
  club?: string;
}) {
  const t = useTranslations('pass');
  return (
    <section
      aria-label={t('title')}
      className="mx-auto max-w-[520px] rounded-card border border-t-8 border-border border-t-lime bg-white p-6 text-center shadow-card sm:p-8"
    >
      <Logo on="white" />
      {club && <p className="mt-1 text-sm text-steel">{club}</p>}
      <Qr text={code} label={t('qr')} className="mx-auto mt-4 w-full max-w-64" />
      <p className="text-sm text-steel">
        {t('show')} •{' '}
        <span dir="ltr" className="font-mono font-bold text-navy">
          {t('code', { code })}
        </span>
      </p>
      <h2 className="mt-4 text-2xl font-bold">{name}</h2>
      {nameAr && (
        <p lang="ar" dir="rtl" className="text-lg">
          {nameAr}
        </p>
      )}
      <div className="mt-5 text-start">
        <Facts
          items={[
            [t('validOn'), f.longDay(visitDate)],
            [t('birthDate'), birthDate && f.date(birthDate)],
            [t('invitedBy'), invitedBy],
          ]}
        />
      </div>
      <p className="mt-4 text-xs text-steel">{t('gateText')}</p>
    </section>
  );
}
