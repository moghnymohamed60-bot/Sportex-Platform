'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Select, TextField } from '@/components/ui/field';
import { Card } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { schemaResolver } from '@/lib/form';
import { useAction } from '@/lib/use-action';
import {
  type MedicalCase,
  saveDiagnosisSchema,
  type SaveDiagnosisInput,
  severities,
} from '@/shared';

export function DiagnosisForm({
  id,
  diagnosis,
  severity,
}: Pick<MedicalCase, 'id' | 'diagnosis' | 'severity'>) {
  const t = useTranslations('staff.case');
  const levels = useTranslations('staff.severity');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const form = useForm<SaveDiagnosisInput>({
    defaultValues: {
      diagnosis: diagnosis ?? '',
      severity: severities.find((one) => one === severity) ?? 'Mild',
    },
    resolver: schemaResolver<SaveDiagnosisInput, SaveDiagnosisInput>(
      saveDiagnosisSchema,
      t('diagnosisCheck'),
    ),
  });
  const { errors, isDirty } = form.formState;
  return (
    <Card title={t('diagnosis')} note={t('diagnosisNote')}>
      <form
        method="post"
        noValidate
        className="space-y-5"
        onSubmit={form.handleSubmit(async (body) => {
          if (!(await run(() => api('PUT', `doctor/cases/${id}/diagnosis`, { body })))) return;
          form.reset(body);
          toast(t('diagnosisSaved'));
          router.refresh();
        })}
      >
        <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
          <TextField
            label={t('diagnosis')}
            maxLength={150}
            placeholder={t('diagnosisPlaceholder')}
            error={errors.diagnosis?.message}
            {...form.register('diagnosis')}
          />
          <Select label={t('severity')} {...form.register('severity')}>
            {severities.map((one) => (
              <option key={one} value={one}>
                {levels(one)}
              </option>
            ))}
          </Select>
        </div>
        <Failure error={error} />
        <Button type="submit" busy={busy} disabled={!isDirty && !!diagnosis}>
          {t('saveDiagnosis')}
        </Button>
      </form>
    </Card>
  );
}
