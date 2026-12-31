import { useTranslations } from 'next-intl';
import { ButtonLink } from '@/components/ui/button';
import { Chip, Facts, Table, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import type { CaseItem, CaseStage, ClearanceStatus, InjuryReport } from '@/shared';

const stageTones: Record<CaseStage, Tone> = {
  NEW: 'red',
  TREATMENT: 'lime',
  RECOVERY: 'blue',
  READY_TO_CLEAR: 'amber',
  CLOSED: 'grey',
};
export function StageChip({ stage }: { stage: CaseStage }) {
  const t = useTranslations('staff.stages');
  return <Chip tone={stageTones[stage]}>{t(stage)}</Chip>;
}
export function ClearanceChip({ status }: { status: ClearanceStatus }) {
  const t = useTranslations('staff.clearanceStatus');
  return <Chip tone={status === 'CLEARED' ? 'blue' : 'red'}>{t(status)}</Chip>;
}

/** "Right ankle" */
export function useInjuryName() {
  const t = useTranslations('staff');
  return ({ bodyArea, side }: Pick<InjuryReport, 'bodyArea' | 'side'>) => {
    const area = t(`areas.${bodyArea}`);
    return side ? t(`sides.${side}`, { area: area.toLowerCase() }) : area;
  };
}

export const playerLine = ({ memberNo, shirtNo, team }: Omit<CaseItem['player'], 'name'>) =>
  f.dots(memberNo, shirtNo !== null && `#${shirtNo}`, team);

export const caseHref = ({ caseId, reportId }: Pick<CaseItem, 'caseId' | 'reportId'>) =>
  caseId ? `/doctor/cases/${caseId}` : `/doctor/inbox?report=${reportId}`;

export function CaseTable({ label, items }: { label: string; items: CaseItem[] }) {
  const t = useTranslations('staff');
  const injuryName = useInjuryName();
  return (
    <Table
      label={label}
      head={[
        ...(['player', 'injury', 'date', 'stage', 'clearance'] as const).map((key) =>
          t(`cases.${key}`),
        ),
        <span key="open" className="sr-only">
          {t('cases.open')}
        </span>,
      ]}
    >
      {items.map((item) => {
        const action = t(item.stage === 'NEW' ? 'cases.review' : 'cases.open');
        return (
          <tr key={item.caseId ?? item.reportId}>
            <td>
              <span className="block font-bold">{item.player.name}</span>
              <span className="text-xs text-steel">{playerLine(item.player)}</span>
            </td>
            <td>
              {item.diagnosis ?? (item.injury ? injuryName(item.injury) : t('cases.noDiagnosis'))}
              {item.coach && (
                <span className="block text-xs text-steel">
                  {t('cases.from', { coach: item.coach })}
                </span>
              )}
            </td>
            <td>{f.dayMonth(item.at)}</td>
            <td>
              <span className="flex flex-wrap gap-2">
                <StageChip stage={item.stage} />
                {item.questions > 0 && (
                  <Chip tone="amber">{t('cases.questions', { count: item.questions })}</Chip>
                )}
              </span>
            </td>
            <td>
              <ClearanceChip status={item.clearance} />
            </td>
            <td className="text-end">
              <ButtonLink
                href={caseHref(item)}
                variant="outline"
                aria-label={`${action}: ${item.player.name}`}
              >
                {action}
              </ButtonLink>
            </td>
          </tr>
        );
      })}
    </Table>
  );
}

/** What the coach wrote. */
export function ReportFacts({ report }: { report: InjuryReport }) {
  const t = useTranslations('staff.report');
  const injuryName = useInjuryName();
  return (
    <>
      <Facts
        items={[
          [t('when'), f.moment(report.happenedAt)],
          [t('during'), report.during],
          [t('area'), injuryName(report)],
          [t('pain'), t('painLevel', { level: report.painLevel })],
        ]}
      />
      <div className="mt-2.5 border-t border-border pt-2.5 text-sm">
        <p className="text-steel">{t('description')}</p>
        <p className="font-semibold whitespace-pre-line">{report.description}</p>
      </div>
    </>
  );
}
