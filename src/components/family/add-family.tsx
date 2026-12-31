'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Choices, TextField } from '@/components/ui/field';
import { Facts, Notice } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api, ApiError } from '@/lib/api';
import { schemaResolver } from '@/lib/form';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { findFamilySchema, type FindFamilyInput, type FoundFamily, type Relation } from '@/shared';

/** First finds the person by number and birth date, then adds them. */
export function AddFamily() {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error, setError } = useAction();
  const [found, setFound] = useState<{ input: FindFamilyInput; person: FoundFamily }>();
  const [relation, setRelation] = useState<Relation>();
  const [missing, setMissing] = useState(false);
  const form = useForm<FindFamilyInput, unknown, FindFamilyInput>({
    defaultValues: { number: '', birthDate: '' },
    resolver: schemaResolver(findFamilySchema, (field) =>
      t(field === 'number' ? 'family.numberRequired' : 'family.dateRequired'),
    ),
  });
  const { errors } = form.formState;
  const known =
    error instanceof ApiError &&
    (error.code === 'MEMBERSHIP_NOT_MATCHED'
      ? t('family.notMatched')
      : error.code === 'CONFLICT' && t('family.conflict'));
  const problem = known ? <Notice tone="red">{known}</Notice> : <Failure error={error} />;

  if (!found) {
    return (
      <form
        method="post"
        noValidate
        className="space-y-5"
        onSubmit={form.handleSubmit(async (input) => {
          const result = await run(() => api<FoundFamily>('POST', 'family/find', { body: input }));
          if (!result) return;
          setRelation(undefined);
          setFound({ input, person: result.data });
        })}
      >
        <h2 className="text-lg font-bold">{t('family.verifyTitle')}</h2>
        <TextField
          label={t('family.number')}
          placeholder={t('family.numberPlaceholder')}
          hint={t('family.numberHint')}
          inputMode="numeric"
          autoComplete="off"
          error={errors.number?.message}
          {...form.register('number')}
        />
        <TextField
          type="date"
          label={t('family.birthDate')}
          error={errors.birthDate?.message}
          {...form.register('birthDate')}
        />
        <div role="alert">{problem}</div>
        <Button type="submit" size="cta" className="w-full" busy={busy}>
          {t('family.verify')}
        </Button>
      </form>
    );
  }
  const { person, input } = found;
  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold" role="status">
        ✓ {t('family.found')}
      </h2>
      <Facts
        items={[
          [t('family.name'), person.fullName],
          [t('family.number'), person.memberNo],
          [
            t('family.birthDate'),
            t('family.ageValue', { date: f.date(person.birthDate), age: person.age }),
          ],
          [t('family.type'), t(`memberType.${person.type}`)],
        ]}
      />
      <Choices
        label={t('family.relation')}
        value={relation}
        onChange={(value) => {
          setRelation(value);
          setMissing(false);
        }}
        columns="grid-cols-2"
        options={person.relations.map((value) => ({ value, label: t(`relation.${value}`) }))}
        error={missing ? t('family.relationRequired') : undefined}
      />
      <div role="alert">{problem}</div>
      <Button
        size="cta"
        className="w-full"
        busy={busy}
        onClick={async () => {
          if (!relation) return setMissing(true);
          if (!(await run(() => api('POST', 'family', { body: { ...input, relation } })))) return;
          toast(t('family.added', { name: person.fullName }));
          router.push('/family');
          router.refresh();
        }}
      >
        {t('family.addConfirm')}
      </Button>
      <Button
        variant="outline"
        size="lg"
        className="w-full"
        onClick={() => {
          setError(null);
          setFound(undefined);
        }}
      >
        {t('family.again')}
      </Button>
    </div>
  );
}
