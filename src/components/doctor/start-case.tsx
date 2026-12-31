'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import type { MedicalCase } from '@/shared';

export function StartCase({ reportId }: { reportId: string }) {
  const t = useTranslations('staff.report');
  const router = useRouter();
  const { run, busy, error } = useAction();
  return (
    <div className="space-y-4">
      <Failure error={error} />
      <Button
        size="lg"
        busy={busy}
        onClick={async () => {
          const found = await run(() =>
            api<MedicalCase>('POST', `doctor/reports/${reportId}/case`),
          );
          if (found) router.push(`/doctor/cases/${found.data.id}`);
        }}
      >
        {t('start')}
      </Button>
    </div>
  );
}
