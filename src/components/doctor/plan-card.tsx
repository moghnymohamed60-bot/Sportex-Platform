'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, Chip, Empty, Notice } from '@/components/ui/parts';
import * as f from '@/lib/format';
import type { MedicalCase, PlanDraft } from '@/shared';
import { PlanForm } from './plan-form';

/** The plan the player follows, and the form to write one. */
export function PlanCard({ data }: { data: MedicalCase }) {
  const t = useTranslations('staff.plan');
  const { plan, draft } = data;
  const closed = data.stage === 'CLOSED';
  const [editing, setEditing] = useState(!plan);
  if (editing && !closed) {
    return (
      <Card title={t('title')} note={t('note')}>
        {plan && (
          <div className="mb-5">
            <Notice>{t('replaces')}</Notice>
          </div>
        )}
        {/* A new draft from the advice page starts the form again. */}
        <PlanForm key={JSON.stringify(draft)} data={data} onClose={() => setEditing(false)} />
      </Card>
    );
  }
  return (
    <Card
      title={t('title')}
      note={plan && t('sent', { at: f.moment(plan.sentAt), name: plan.sentBy })}
      aside={
        plan && (
          <Chip tone={plan.readBy.length ? 'lime' : 'amber'}>
            {t(plan.readBy.length ? 'confirmed' : 'unread')}
          </Chip>
        )
      }
    >
      {plan ? (
        <>
          {plan.readBy.map(({ name, at }) => (
            <p key={name} className="mb-3 text-xs text-steel">
              {t('readBy', { name, at: f.moment(at) })}
            </p>
          ))}
          <PlanView plan={plan} />
        </>
      ) : (
        <Empty icon="file" title={t('none')} />
      )}
      {!closed && (
        <Button variant="outline" className="mt-5" onClick={() => setEditing(true)}>
          {t(draft ? 'continue' : 'change')}
        </Button>
      )}
    </Card>
  );
}

function PlanView({ plan }: { plan: PlanDraft }) {
  const t = useTranslations('staff.plan');
  const { roadmap, treatment, canDo, avoid, contactIf, checkUp } = plan.sections;
  const parts: [string, string[]][] = [
    [t('summary'), [plan.summary]],
    [t('returnOn'), plan.returnOn ? [f.date(plan.returnOn)] : []],
    [
      t('roadmap'),
      roadmap.map(({ title, from, to }) =>
        to
          ? t('stepRange', { title, from: f.shortDay(from), to: f.shortDay(to) })
          : t('stepFrom', { title, from: f.shortDay(from) }),
      ),
    ],
    [
      t('treatment'),
      treatment.map((task) =>
        f.dots(
          task.title,
          task.note,
          task.timesPerDay && t('times', { count: task.timesPerDay }),
          task.unlocksOn && t('unlocks', { day: f.shortDay(task.unlocksOn) }),
        ),
      ),
    ],
    [t('canDo'), canDo],
    [t('avoid'), avoid],
    [t('checkUp'), checkUp ? [f.dots(f.moment(checkUp.at), checkUp.place, checkUp.note)] : []],
    [t('contactIf'), contactIf],
  ];
  return (
    <div className="space-y-4 text-sm">
      <p className="text-base font-bold">{plan.title}</p>
      {parts.map(
        ([label, items]) =>
          items.length > 0 && (
            <div key={label}>
              <h3 className="text-steel">{label}</h3>
              <ul className={items.length > 1 ? 'list-disc ps-5' : ''}>
                {items.map((item) => (
                  <li key={item} className="font-semibold whitespace-pre-line">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ),
      )}
    </div>
  );
}
