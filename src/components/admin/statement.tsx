import { useTranslations } from 'next-intl';
import { Card, Table } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { earningLines, growth, type Finance, type MoneyFigures } from '@/shared';

/** What is below zero stands in brackets, as accountants write it. */
export const Amount = ({ piastres }: { piastres: number }) => (
  <span className={cx('whitespace-nowrap tabular-nums', piastres < 0 && 'text-red')}>
    {!piastres ? '–' : piastres < 0 ? `(${f.pounds(-piastres)})` : f.pounds(piastres)}
  </span>
);

/** The revenue of everything the club offers, beside the periods it is compared with. */
export function Statement({ page: { streams, total } }: { page: Finance }) {
  const t = useTranslations('admin.finance');
  const columns = ['now', 'previous', 'change', 'percent', 'lastYear', 'year'] as const;
  const cells = (figures: MoneyFigures) => {
    const { earned, previous, lastYear, year } = figures;
    const grown = growth(earned, previous);
    return (
      <>
        <td>
          <Amount piastres={earned} />
        </td>
        <td>
          <Amount piastres={previous} />
        </td>
        <td>
          <Amount piastres={earned - previous} />
        </td>
        <td className="tabular-nums">{grown === null ? '–' : f.change(grown)}</td>
        <td>
          <Amount piastres={lastYear} />
        </td>
        <td>
          <Amount piastres={year} />
        </td>
      </>
    );
  };
  return (
    <Card title={t('statement.title')} note={t('statement.note')}>
      <Table
        label={t('statement.title')}
        head={[
          t('statement.line'),
          ...columns.map((key) => (
            <span key={key} className="block text-end">
              {t(`statement.${key}`)}
            </span>
          )),
        ]}
      >
        {streams.flatMap((row) => [
          <tr key={row.stream} className="bg-tint font-bold [&_td+td]:text-end">
            <td className="ps-3">{t(`stream.${row.stream}`)}</td>
            {cells(row.total)}
          </tr>,
          ...earningLines(row).map(({ name, figures }) => (
            <tr key={`${row.stream}${name}`} className="[&_td+td]:text-end">
              <td className="ps-6">{name}</td>
              {cells(figures)}
            </tr>
          )),
        ])}
        <tr className="border-t-2 border-navy text-base font-bold [&_td+td]:text-end">
          <td className="ps-3">{t('statement.total')}</td>
          {cells(total)}
        </tr>
      </Table>
    </Card>
  );
}
