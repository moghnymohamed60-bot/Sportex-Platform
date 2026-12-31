'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionButton } from '@/components/ui/action';
import { Checkbox } from '@/components/ui/field';
import { Card } from '@/components/ui/parts';
import { type Operations, type ReportPart, reportParts } from '@/shared';
import { OperationsView } from './operations';

/** The preview follows the parts that are ticked. */
export function ReportBuilder({
  figures,
  period,
  from,
  to,
  sport,
}: {
  figures: Operations;
  period: string;
  from: string;
  to: string;
  sport?: string;
}) {
  const t = useTranslations('admin.reports');
  const [parts, setParts] = useState<ReportPart[]>([...reportParts]);
  const has = (part: ReportPart) => parts.includes(part);
  return (
    <Card title={t('preview')} note={period}>
      <fieldset className="mb-5">
        <legend className="text-sm font-semibold">{t('include')}</legend>
        <div className="flex flex-wrap gap-x-6">
          {reportParts.map((part) => (
            <Checkbox
              key={part}
              label={t(`part.${part}`)}
              checked={has(part)}
              onChange={({ target }) =>
                setParts(reportParts.filter((one) => (one === part ? target.checked : has(one))))
              }
            />
          ))}
        </div>
      </fieldset>
      {parts.length ? (
        <OperationsView
          figures={{
            sport: figures.sport,
            members: has('MEMBERS') ? figures.members : null,
            revenue: has('REVENUE') ? figures.revenue : null,
            attendance: has('ATTENDANCE') ? figures.attendance : null,
            visitors: has('VISITORS') ? figures.visitors : null,
          }}
        />
      ) : (
        <p role="status" className="text-sm text-red">
          {t('choose')}
        </p>
      )}
      <div className="mt-6">
        <ActionButton
          size="lg"
          path="admin/reports"
          body={{ from, to, sport, parts }}
          done={t('saved')}
          disabled={!parts.length}
        >
          {t('save')}
        </ActionButton>
      </div>
    </Card>
  );
}
