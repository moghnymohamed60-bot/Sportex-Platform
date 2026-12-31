import { getTranslations } from 'next-intl/server';
import { Card, Chip, Empty, Table } from '@/components/ui/parts';
import * as f from '@/lib/format';
import type { GateEntry } from '@/shared';

/** The last people at the gate. */
export async function Entries({ items }: { items: GateEntry[] }) {
  const t = await getTranslations('staff.entries');
  return (
    <Card title={t('title')}>
      {items.length ? (
        <Table label={t('title')} head={[t('visitor'), t('host'), t('time'), t('decision')]}>
          {items.map(({ id, visitor, host, at, admitted, reason }) => (
            <tr key={id}>
              <td className="font-bold">{visitor}</td>
              <td>{host}</td>
              <td>{f.moment(at)}</td>
              <td>
                <Chip tone={admitted ? 'blue' : 'red'}>{t(admitted ? 'admitted' : 'denied')}</Chip>
                {reason && <p className="mt-1 text-xs text-steel">{reason}</p>}
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty icon="qr" title={t('none')} />
      )}
    </Card>
  );
}
