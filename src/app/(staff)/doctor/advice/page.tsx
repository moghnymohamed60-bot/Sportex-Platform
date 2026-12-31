import { getTranslations } from 'next-intl/server';
import { MedicalFiles, UploadFile } from '@/components/doctor/files';
import { useInjuryName } from '@/components/doctor/parts';
import { ActionButton } from '@/components/ui/action';
import { Button, ButtonLink } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Empty, Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import type { CaseItem, MedicalCase, PlanSuggestion } from '@/shared';

export const generateMetadata = titled('doctor.advice.title');

export default async function AdvicePage({ searchParams }: PageProps<'/doctor/advice'>) {
  const actor = await requireRole('DOCTOR');
  const wanted = idOf((await searchParams).case);
  const { doctor } = services();
  const [t, { items }] = await Promise.all([
    getTranslations(),
    doctor.cases(actor, { state: 'OPEN', limit: 50 }),
  ]);
  const id = wanted ?? items[0]?.caseId;
  const data = id ? await orNotFound(doctor.get(actor, id)) : null;
  const suggestion =
    data?.report && data.stage !== 'CLOSED' ? await doctor.suggestion(actor, data.id) : null;
  return (
    <>
      <PageHead
        trail={[{ label: t('staff.desk.trail'), href: '/doctor' }]}
        title={t('doctor.advice.title')}
        subtitle={t('doctor.advice.subtitle')}
      />
      {!data ? (
        <Card>
          <Empty icon="file" title={t('doctor.cases.none')} text={t('staff.desk.nothingText')} />
        </Card>
      ) : (
        <>
          <form action="/doctor/advice" className="mb-5 flex max-w-xl flex-wrap items-end gap-3">
            <Select
              key={data.id}
              name="case"
              label={t('doctor.advice.choose')}
              defaultValue={data.id}
              className="min-w-56 grow"
            >
              <CaseOptions items={items} current={data} />
            </Select>
            <Button type="submit" variant="outline" className="min-h-12">
              {t('doctor.advice.show')}
            </Button>
          </form>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Card title={t('doctor.advice.upload')} note={data.player.name}>
              <UploadFile caseId={data.id} />
              <MedicalFiles files={data.files} />
            </Card>
            <Suggestion data={data} suggestion={suggestion} />
          </div>
        </>
      )}
    </>
  );
}

function CaseOptions({ items, current }: { items: CaseItem[]; current: MedicalCase }) {
  const injuryName = useInjuryName();
  const known = items.some(({ caseId }) => caseId === current.id);
  return (
    <>
      {!known && <option value={current.id}>{current.player.name}</option>}
      {items.map((item) => (
        <option key={item.caseId} value={item.caseId ?? ''}>
          {f.dots(item.player.name, item.diagnosis ?? (item.injury && injuryName(item.injury)))}
        </option>
      ))}
    </>
  );
}

async function Suggestion({
  data,
  suggestion,
}: {
  data: MedicalCase;
  suggestion: PlanSuggestion | null;
}) {
  const t = await getTranslations('doctor.advice');
  const common = await getTranslations('common');
  const back = `/doctor/cases/${data.id}`;
  if (!suggestion) {
    return (
      <Card title={t('suggested')}>
        <Empty icon="info" title={t('noSuggestion')} text={t('noSuggestionText')}>
          <ButtonLink href={back} variant="outline">
            {t('toCase')}
          </ButtonLink>
        </Empty>
      </Card>
    );
  }
  const { points, plan } = suggestion;
  const lines = [
    t('off', { date: f.longDay(points.returnOn) }),
    t('start', { tasks: points.treatment.join(', ') }),
    t('check', { check: points.check }),
  ];
  const { title, startsOn, returnOn } = data.draft ?? data.plan ?? {};
  return (
    <Card
      title={t('suggested')}
      note={t('suggestedNote')}
      aside={data.draft && <Chip tone="amber">{t('hasDraft')}</Chip>}
    >
      <ul className="mb-5 space-y-3">
        {lines.map((line) => (
          <li key={line} className="flex items-start gap-3 rounded-xl bg-bg p-4 text-sm">
            <Icon name="check" className="size-5 text-blue" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
      <div className="mb-5">
        <Notice>{t('decides')}</Notice>
      </div>
      <div className="flex flex-wrap gap-3">
        <ActionButton
          method="PUT"
          path={`doctor/cases/${data.id}/plan`}
          body={plan}
          done={t('accepted')}
          then={back}
          confirm={
            data.draft
              ? {
                  title: t('replaceTitle'),
                  text: t('replaceText', {
                    title: title || t('untitled'),
                    from: startsOn ? f.date(startsOn) : '',
                    to: returnOn ? f.date(returnOn) : '…',
                  }),
                  yes: t('accept'),
                  no: common('back'),
                }
              : undefined
          }
        >
          {t('accept')}
        </ActionButton>
        <ButtonLink href={back} variant="outline">
          {t('skip')}
        </ButtonLink>
      </div>
    </Card>
  );
}
