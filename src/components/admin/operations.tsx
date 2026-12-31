import { useTranslations } from 'next-intl';
import { Stat } from '@/components/ui/parts';
import * as f from '@/lib/format';
import type { Operations } from '@/shared';

/** The figures of a report about the club. Parts that were left out don't show. */
export function OperationsView({ figures }: { figures: Operations }) {
  const all = useTranslations();
  const t = useTranslations('admin.reports');
  const { members, revenue, attendance, visitors } = figures;
  const money = (piastres: number) => all('common.money', { amount: f.pounds(piastres) });
  const total = revenue?.reduce((sum, { piastres }) => sum + piastres, 0) ?? 0;
  const most = Math.max(1, ...(revenue ?? []).map(({ piastres }) => piastres));
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {members && (
          <Stat
            icon="users"
            label={t('joined')}
            value={members.joined}
            hint={`${t('active')}: ${members.active}`}
          />
        )}
        {revenue && <Stat icon="card" tone="lime" label={t('revenue')} value={money(total)} />}
        {attendance && (
          <Stat
            icon="check"
            label={t('attendance')}
            value={
              attendance.total
                ? `${Math.round((attendance.attended / attendance.total) * 100)}%`
                : '–'
            }
            hint={
              attendance.sessions
                ? t('sessions', { count: attendance.sessions })
                : t('noAttendance')
            }
          />
        )}
        {visitors && (
          <Stat
            icon="qr"
            label={t('visitors')}
            value={visitors.admitted}
            hint={t('denied', { count: visitors.denied })}
          />
        )}
      </div>
      {revenue && (
        <section>
          <h3 className="mb-3 font-bold">{t('bySource')}</h3>
          {revenue.length ? (
            <dl className="space-y-3 text-sm">
              {[...revenue]
                .sort((a, b) => b.piastres - a.piastres)
                .map(({ purpose, piastres }) => (
                  <div key={purpose}>
                    <div className="mb-1 flex justify-between gap-4">
                      <dt>{all(`payments.purpose.${purpose}`)}</dt>
                      <dd className="font-bold">{money(piastres)}</dd>
                    </div>
                    <div aria-hidden className="h-3">
                      <div
                        className="h-full min-w-0.5 rounded-e bg-blue"
                        style={{ width: `${(Math.max(piastres, 0) / most) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
            </dl>
          ) : (
            <p className="text-sm text-steel">{t('noRevenue')}</p>
          )}
        </section>
      )}
    </div>
  );
}
