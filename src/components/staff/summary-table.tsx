import { useTranslations } from 'next-intl';
import { Chip, Table } from '@/components/ui/parts';
import type { InjurySummary } from '@/shared';

/** Injuries in totals. It is all that the club's office sees of the medical desk. */
export function SummaryTable({ label, rows }: { label: string; rows: InjurySummary['rows'] }) {
  const t = useTranslations('doctor.reports.columns');
  const keys = ['team', 'injuries', 'recovered', 'open', 'availability'] as const;
  return (
    <Table label={label} head={keys.map((key) => t(key))}>
      {rows.map((row) => (
        <tr key={row.team}>
          <td className="font-bold">{row.team}</td>
          <td>{row.injuries}</td>
          <td>{row.recovered}</td>
          <td>{row.open}</td>
          <td>
            <Chip tone={row.availability >= 90 ? 'blue' : 'amber'}>{row.availability}%</Chip>
          </td>
        </tr>
      ))}
    </Table>
  );
}
