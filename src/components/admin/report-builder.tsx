'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionButton } from '@/components/ui/action';
import { Checkbox } from '@/components/ui/field';
import { Card } from '@/components/ui/parts';
import { onlyParts, type Operations, type ReportPart, reportParts } from '@/shared';
import { OperationsView } from './operations';
import { FileLinks } from './report-head';

/** The preview, the saved report and the files follow the parts that are ticked. */
export function ReportBuilder({
  figures,
  before,
  period,
  from,
  to,
  sport,
  query,
}: {
  figures: Operations;
  before: Operations;
  period: string;
  from: string;
  to: string;
  sport?: string;
  /** The period and the sport as the address has them. */
  query: string;
}) {
  const t = useTranslations('admin.reports');
  const [parts, setParts] = useState<ReportPart[]>([...reportParts]);
  return (
    <Card title={t('tabs.ACTIVITY')} note={period}>
      <fieldset className="mb-5">
        <legend className="text-sm font-semibold">{t('include')}</legend>
        <div className="flex flex-wrap gap-x-6">
          {reportParts.map((part) => (
            <Checkbox
              key={part}
              label={t(`part.${part}`)}
              checked={parts.includes(part)}
              onChange={({ target }) =>
                setParts(
                  reportParts.filter((one) =>
                    one === part ? target.checked : parts.includes(one),
                  ),
                )
              }
            />
          ))}
        </div>
      </fieldset>
      {parts.length ? (
        <>
          <OperationsView figures={onlyParts(figures, parts)} before={onlyParts(before, parts)} />
          <div className="mt-8 flex flex-wrap gap-3">
            <FileLinks path="/admin/reports/activity" query={`${query}&parts=${parts.join()}`} />
            <ActionButton
              size="lg"
              variant="outline"
              path="admin/reports"
              body={{ from, to, sport, parts }}
              done={t('saved')}
            >
              {t('save')}
            </ActionButton>
          </div>
        </>
      ) : (
        <p role="status" className="text-sm text-red">
          {t('choose')}
        </p>
      )}
    </Card>
  );
}
