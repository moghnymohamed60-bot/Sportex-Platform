import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { DiagnosisForm } from '@/components/doctor/diagnosis-form';
import { ClearanceChip, playerLine, ReportFacts, StageChip } from '@/components/doctor/parts';
import { PlanCard } from '@/components/doctor/plan-card';
import { AnswerForm } from '@/components/doctor/answer-form';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Avatar, Card, Chip, Facts, Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('staff.case.title');

export default async function CasePage({ params }: PageProps<'/doctor/cases/[id]'>) {
  const actor = await requireRole('DOCTOR');
  const { id } = await params;
  const [t, data] = await Promise.all([
    getTranslations(),
    orNotFound(services().doctor.get(actor, id)),
  ]);
  const { player, report, history, clearance, files, questions } = data;
  const closed = data.stage === 'CLOSED';
  const held = clearance.status === 'MEDICAL_HOLD';
  const repeats = history.filter(({ sameArea }) => sameArea).length;
  const next = held ? 'clear' : 'hold';
  const firstName = f.firstName(player.name);
  return (
    <>
      <PageHead
        trail={[
          { label: t('staff.desk.trail'), href: '/doctor' },
          { label: t('doctor.nav.cases'), href: '/doctor/cases' },
        ]}
        title={t(closed ? 'staff.case.closedTitle' : 'staff.case.title')}
        here={player.name}
        subtitle={t('staff.case.subtitle')}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-5">
          <Card title={t('doctor.case.record')} aside={<StageChip stage={data.stage} />}>
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={player.name} tone="lime" className="size-12 text-base" />
              <div className="min-w-0">
                <p className="font-bold">{player.name}</p>
                <p className="text-xs text-steel">{playerLine(player)}</p>
              </div>
            </div>
            <Facts
              items={[
                [t('staff.case.age'), player.age],
                [t('staff.case.opened'), f.date(data.openedAt)],
                [t('staff.case.closed'), data.closedAt && f.date(data.closedAt)],
                [t('doctor.case.lastCheck'), clearance.at && f.date(clearance.at)],
              ]}
            />
          </Card>
          <Card
            title={t('staff.clearance.title')}
            aside={<ClearanceChip status={clearance.status} />}
          >
            <p className="mb-4 text-sm text-steel">{t('staff.clearance.note')}</p>
            <div className="flex flex-wrap gap-3">
              <ActionButton
                path={`doctor/cases/${id}/clearance`}
                body={{ status: held ? 'CLEARED' : 'MEDICAL_HOLD' }}
                variant={held ? 'primary' : 'danger-outline'}
                done={t(`staff.clearance.${next}Done`)}
                confirm={{
                  title: t(`staff.clearance.${next}Title`, { name: firstName }),
                  text: t(`staff.clearance.${next}Text`),
                  yes: t(`staff.clearance.${next}`),
                  no: t('common.back'),
                }}
              >
                {t(`staff.clearance.${next}`)}
              </ActionButton>
              {!held && !closed && (
                <ActionButton
                  path={`doctor/cases/${id}/clearance`}
                  body={{ status: 'CLEARED' }}
                  variant="outline"
                  done={t('doctor.case.closedDone')}
                >
                  {t('staff.clearance.close')}
                </ActionButton>
              )}
            </div>
          </Card>
          <Card title={t('staff.case.history')}>
            {repeats > 0 && (
              <div className="mb-3">
                <Notice tone="amber">{t('staff.case.repeat', { count: repeats })}</Notice>
              </div>
            )}
            {history.length ? (
              <ul className="divide-y divide-border">
                {history.map((one) => (
                  <li key={one.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                    <Link
                      href={`/doctor/cases/${one.id}`}
                      className="font-semibold text-ink hover:underline"
                    >
                      {one.diagnosis ?? t('staff.cases.noDiagnosis')}
                    </Link>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-steel">
                      {f.date(one.openedAt)}
                      {one.sameArea && <Chip tone="amber">{t('staff.case.sameArea')}</Chip>}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-steel">{t('staff.case.noHistory')}</p>
            )}
          </Card>
          <Card
            title={t('doctor.advice.files')}
            note={t('doctor.advice.count', { count: files.length })}
          >
            <ButtonLink href={`/doctor/advice?case=${id}`} variant="outline">
              {t('doctor.nav.advice')}
            </ButtonLink>
          </Card>
        </div>
        <div className="space-y-5">
          {report && (
            <Card
              title={t('staff.report.from', { coach: report.coach })}
              note={t('staff.report.sent', { at: f.moment(report.sentAt) })}
            >
              <ReportFacts report={report} />
            </Card>
          )}
          {questions.length > 0 && (
            <Card title={t('staff.questions.title')} note={t('doctor.case.questionsNote')}>
              <ul className="space-y-5">
                {questions.map((item) => (
                  <li key={item.id}>
                    <p className="text-xs text-steel">
                      {f.dots(item.askedBy, f.moment(item.askedAt))}
                    </p>
                    <p className="mb-2 font-semibold whitespace-pre-line">{item.question}</p>
                    {item.answer ? (
                      <div className="rounded-xl bg-bg p-4 text-sm">
                        <p className="text-xs text-slate">
                          {f.dots(item.answeredBy, item.answeredAt && f.moment(item.answeredAt))}
                        </p>
                        <p className="whitespace-pre-line">{item.answer}</p>
                      </div>
                    ) : (
                      <AnswerForm id={item.id} name={f.firstName(item.askedBy)} />
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <DiagnosisForm id={id} diagnosis={data.diagnosis} severity={data.severity} />
          <PlanCard data={data} />
        </div>
      </div>
    </>
  );
}
