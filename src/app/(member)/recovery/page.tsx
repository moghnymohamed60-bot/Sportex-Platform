import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Questions } from '@/components/recovery/questions';
import { Tasks } from '@/components/recovery/tasks';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import {
  Avatar,
  Card,
  Chip,
  Empty,
  Facts,
  Notice,
  PageHead,
  Section,
  Tabs,
} from '@/components/ui/parts';
import { PrintButton } from '@/components/ui/print-button';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { progress, shortDoctor } from '@/lib/recovery';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import type { Recovery, RecoveryPlan } from '@/shared';

export const generateMetadata = titled('recovery.title');

export default async function RecoveryPage({ searchParams }: PageProps<'/recovery'>) {
  const actor = await requireRole('MEMBER');
  const query = await searchParams;
  const data = await orNotFound(services().recovery.get(actor, idOf(query.member)));
  const t = await getTranslations();
  const { plan, people } = data;
  const person = people.find(({ memberId }) => memberId === data.memberId);
  const cleared = data.clearance.status === 'CLEARED';
  return (
    <>
      <PageHead
        trail={[{ label: t('services.title'), href: '/services' }]}
        title={
          !person || person.you
            ? t('recovery.title')
            : t('recovery.titleOf', { name: f.firstName(person.fullName) })
        }
        subtitle={person?.fullName}
      >
        {plan && (
          <PrintButton variant="outline" className="print:hidden">
            {t('common.print')}
          </PrintButton>
        )}
      </PageHead>
      {people.length > 1 && (
        <Tabs
          label={t('recovery.whose')}
          current={data.memberId}
          items={people.map(({ memberId, fullName }) => ({
            key: memberId,
            label: fullName,
            href: `/recovery?member=${memberId}`,
          }))}
        />
      )}
      {plan ? (
        <Plan
          data={data}
          plan={plan}
          change={Boolean(query.change)}
          phone={(await services().account.club(actor)).phone}
        />
      ) : (
        <Card>
          {data.waiting ? (
            <Empty
              icon="clock"
              title={t('recovery.waitingTitle')}
              text={t('recovery.waitingText')}
            />
          ) : (
            <Empty
              icon="heart"
              title={t(cleared ? 'recovery.noneTitle' : 'recovery.holdTitle')}
              text={t(cleared ? 'recovery.noneText' : 'recovery.holdText')}
            />
          )}
        </Card>
      )}
      {data.past.length > 0 && (
        <Section title={t('recovery.past')}>
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.past.map((item) => (
              <li key={item.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">{item.diagnosis}</p>
                    <p className="text-sm text-steel">
                      {t('recovery.pastBy', { doctor: item.doctor, date: f.date(item.openedAt) })}
                    </p>
                  </div>
                  <Chip tone="lime">
                    {t('recovery.pastCleared', { date: f.date(item.closedAt) })}
                  </Chip>
                </Card>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <p className="mt-6 text-center text-xs text-steel">{t('recovery.private')}</p>
    </>
  );
}

async function Plan({
  data,
  plan,
  change,
  phone,
}: {
  data: Recovery;
  plan: RecoveryPlan;
  /** The player wants another time for the check-up. */
  change: boolean;
  phone: string | null;
}) {
  const t = await getTranslations();
  const { sections } = plan;
  const { checkUp, roadmap } = sections;
  const { day, total, share, step, weeksLeft } = progress(plan, data.today);
  const doctor = data.doctor ? shortDoctor(data.doctor.fullName) : t('recovery.medicalTeam');
  const title = roadmap[step]?.title ?? plan.title;
  const cleared = data.clearance.status === 'CLEARED';
  const back = plan.returnOn && f.dayMonth(plan.returnOn);
  const check = checkUp && f.dayMonth(checkUp.at);
  const round = 2 * Math.PI * 47;
  return (
    <div className="space-y-5">
      <section className="on-navy rounded-card bg-navy p-6 text-white shadow-card sm:p-8">
        <Chip tone={cleared ? 'lime' : 'amber'}>
          ●&nbsp;
          {t(`recovery.${cleared ? 'cleared' : step === 0 ? 'resting' : 'recovering'}`)}
        </Chip>
        <div className="mt-5 flex flex-wrap items-center gap-6">
          <div className="relative grid size-28 shrink-0 place-content-center text-center">
            <svg aria-hidden viewBox="0 0 104 104" className="absolute inset-0 -rotate-90">
              <g fill="none" strokeWidth="10" strokeLinecap="round">
                <circle cx="52" cy="52" r="47" className="stroke-navy-line" />
                <circle
                  cx="52"
                  cy="52"
                  r="47"
                  className="stroke-lime"
                  strokeDasharray={`${round * share} ${round}`}
                />
              </g>
            </svg>
            <span className="text-xl leading-tight font-bold">{t('recovery.day', { day })}</span>
            {total && <span className="text-xs text-mist">{t('recovery.of', { total })}</span>}
          </div>
          <div className="min-w-0 grow basis-60">
            <h2 className="text-2xl font-bold">
              {weeksLeft === null
                ? title
                : t('recovery.headline', { step: title, count: weeksLeft })}
            </h2>
            <p className="mt-1 text-mist">
              {back && check
                ? t('recovery.returnCheck', { date: back, checkUp: check })
                : back
                  ? t('recovery.return', { date: back })
                  : check && t('recovery.afterCheck', { checkUp: check })}
            </p>
          </div>
        </div>
        {data.doctor && (
          <div className="mt-6 flex items-center gap-3 border-t border-navy-line pt-5">
            <Avatar name={data.doctor.fullName} />
            <div>
              <p className="font-semibold">
                {f.dots(data.doctor.fullName, data.doctor.title ?? t('recovery.medicalTeam'))}
              </p>
              <p className="text-xs text-mist">
                {plan.acknowledgedAt
                  ? t('recovery.confirmed', { at: f.moment(plan.acknowledgedAt) })
                  : f.dots(t('recovery.sent', { at: f.moment(plan.sentAt) }), t('recovery.new'))}
              </p>
            </div>
          </div>
        )}
      </section>

      <Section title={t('recovery.roadmap')}>
        <ol className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
          {roadmap.map((item, index) => {
            const now = index === step;
            return (
              <li
                key={index}
                aria-current={now ? 'step' : undefined}
                className={cx(
                  'flex items-center gap-3 rounded-xl border p-4 sm:block',
                  now ? 'border-blue bg-blue text-white' : 'border-border bg-white',
                )}
              >
                <span
                  className={cx(
                    'grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold text-navy sm:mb-2',
                    now ? 'bg-lime' : 'bg-tint',
                  )}
                >
                  {index + 1}
                </span>
                <span>
                  <span className="block font-bold">{item.title}</span>
                  <span className={cx('block text-xs', now ? 'text-white' : 'text-steel')}>
                    {item.to
                      ? t('recovery.range', {
                          from: f.dayMonth(item.from),
                          to: f.dayMonth(item.to),
                        })
                      : t('recovery.from', { date: f.dayMonth(item.from) })}
                    {now && ` • ${t('recovery.now')}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </Section>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title={t('recovery.found')}>
          <div className="mb-4 rounded-xl bg-tint p-4 text-sm">
            <p className="text-xs font-bold text-ink">{t('recovery.simple')}</p>
            <p>{plan.summary}</p>
          </div>
          <Facts
            items={[
              [t('recovery.facts.diagnosis'), plan.diagnosis],
              [
                t('recovery.facts.severity'),
                plan.severity &&
                  (t.has(`recovery.severity.${plan.severity}`)
                    ? t(`recovery.severity.${plan.severity}`)
                    : plan.severity),
              ],
              [
                t('recovery.facts.happened'),
                plan.happened && f.dots(plan.happened.during, f.dayMonth(plan.happened.at)),
              ],
              [t('recovery.facts.checked'), f.dayMonth(plan.checkedAt)],
            ]}
          />
        </Card>
        <Tasks plan={plan} today={data.today} />
        {(
          [
            ['can', sections.canDo, true],
            ['avoid', sections.avoid, false],
          ] as const
        ).map(
          ([key, lines, good]) =>
            lines.length > 0 && (
              <Card key={key} title={t(`recovery.${key}`)}>
                <ul className="space-y-2 text-sm">
                  {lines.map((line) => (
                    <li key={line} className="flex gap-3">
                      <span
                        aria-hidden
                        className={cx('font-bold', good ? 'text-lime-dark' : 'text-red')}
                      >
                        {good ? '✓' : '✕'}
                      </span>
                      {line}
                    </li>
                  ))}
                </ul>
              </Card>
            ),
        )}
        {checkUp && (
          <Card title={t('recovery.checkUp', { doctor })}>
            <div className="flex items-center gap-4">
              <p className="grid size-16 shrink-0 place-content-center rounded-xl bg-tint text-center">
                <span className="text-xs font-bold text-ink">{f.shortMonth(checkUp.at)}</span>
                <span className="text-xl leading-tight font-bold">{f.dayNumber(checkUp.at)}</span>
              </p>
              <p className="text-sm">
                <span className="block font-bold">
                  {f.dots(f.weekday(checkUp.at), f.time(checkUp.at))}
                </span>
                <span className="text-steel">{checkUp.place}</span>
              </p>
            </div>
            {checkUp.note && <p className="mt-3 text-sm text-steel">{checkUp.note}</p>}
            <div className="mt-4 flex flex-wrap gap-3 print:hidden">
              {/* A file, not a page, so the router must not open it. */}
              <a
                href={`/recovery/check-up.ics?member=${data.memberId}`}
                download
                className={buttonClass('primary')}
              >
                {t('recovery.addCalendar')}
              </a>
              <ButtonLink href={`/recovery?member=${data.memberId}&change=1#ask`} variant="outline">
                {t('recovery.changeTime')}
              </ButtonLink>
            </div>
          </Card>
        )}
        {sections.contactIf.length > 0 && (
          <Card title={t('recovery.contactIf')} className="border-red">
            <ul className="space-y-2 text-sm">
              {sections.contactIf.map((line) => (
                <li key={line} className="flex gap-3">
                  <span aria-hidden className="font-bold text-red">
                    !
                  </span>
                  {line}
                </li>
              ))}
            </ul>
            {phone && (
              <a
                href={`tel:${phone.replace(/[^+\d]/g, '')}`}
                className={buttonClass('danger', 'md', 'mt-4')}
              >
                {t('recovery.call')}
                <span dir="ltr">{phone}</span>
              </a>
            )}
          </Card>
        )}
      </div>

      <div id="ask" className="scroll-mt-24">
        <Questions
          key={String(change)}
          planId={plan.id}
          doctor={doctor}
          questions={plan.questions}
          start={change && check ? t('recovery.changeText', { date: check }) : ''}
        />
      </div>

      {plan.acknowledgedAt ? (
        <Notice tone="lime">
          <p className="font-bold">
            {t('recovery.confirmedTitle', { at: f.moment(plan.acknowledgedAt) })}
          </p>
          <p>
            {checkUp ? t('recovery.confirmedText') : t('recovery.confirmedNoCheck', { doctor })}
          </p>
        </Notice>
      ) : (
        <Card
          title={t('recovery.finished')}
          note={t('recovery.finishedText', { doctor })}
          className="print:hidden"
        >
          <div className="flex flex-wrap gap-3">
            <ActionButton path={`recovery/plans/${plan.id}/acknowledge`} size="lg">
              {t('recovery.understood')}
            </ActionButton>
            <Link href="#ask" className={buttonClass('outline', 'lg')}>
              {t('recovery.askDoctor')}
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
