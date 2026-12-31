import { useTranslations } from 'next-intl';
import { Chip, type Tone } from '@/components/ui/parts';
import type { VisitStatus } from '@/shared';

const tones: Record<VisitStatus, Tone> = {
  PENDING: 'amber',
  APPROVED: 'lime',
  REJECTED: 'red',
  CANCELLED: 'grey',
  COMPLETED: 'blue',
  EXPIRED: 'grey',
};
export function VisitChip({ status }: { status: VisitStatus }) {
  const t = useTranslations('visit.status');
  return <Chip tone={tones[status]}>{t(status)}</Chip>;
}
