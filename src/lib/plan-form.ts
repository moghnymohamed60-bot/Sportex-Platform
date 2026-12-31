import { addDays, type PlanDraft, zonedToUtc } from '@/shared';
import * as f from './format';
import { lines, number, optional } from './form';

/** The plan as the form holds it: text only, and one line for each point of a list. */
export interface PlanValues {
  title: string;
  summary: string;
  startsOn: string;
  returnOn: string;
  roadmap: { title: string; from: string; to: string }[];
  treatment: { title: string; note: string; timesPerDay: string; unlocksOn: string }[];
  canDo: string;
  avoid: string;
  contactIf: string;
  checkUp: { day: string; time: string; place: string; note: string };
}

export const newStep = (from = '') => ({ title: '', from, to: '' });
export const newTask = () => ({ title: '', note: '', timesPerDay: '1', unlocksOn: '' });

export function planValues(plan: PlanDraft | null, today: string, title: string): PlanValues {
  if (!plan) {
    return {
      title,
      summary: '',
      startsOn: today,
      returnOn: '',
      roadmap: [newStep(today)],
      treatment: [newTask()],
      canDo: '',
      avoid: '',
      contactIf: '',
      checkUp: { day: '', time: '', place: '', note: '' },
    };
  }
  const { sections } = plan;
  const { checkUp } = sections;
  return {
    title: plan.title,
    summary: plan.summary,
    startsOn: plan.startsOn,
    returnOn: plan.returnOn ?? '',
    roadmap: sections.roadmap.map((step) => ({ ...step, to: step.to ?? '' })),
    treatment: sections.treatment.map((task) => ({
      title: task.title,
      note: task.note ?? '',
      timesPerDay: String(task.timesPerDay ?? 1),
      unlocksOn: task.unlocksOn ?? '',
    })),
    canDo: sections.canDo.join('\n'),
    avoid: sections.avoid.join('\n'),
    contactIf: sections.contactIf.join('\n'),
    checkUp: {
      day: checkUp ? f.clubDay(checkUp.at) : '',
      time: checkUp ? f.clock(checkUp.at) : '',
      place: checkUp?.place ?? '',
      note: checkUp?.note ?? '',
    },
  };
}

/** Rows without any text are left out, so an empty row at the end does no harm. */
export function planInput(values: PlanValues): unknown {
  const { day, time, place, note } = values.checkUp;
  const planned = day || time || place.trim() || note.trim();
  return {
    title: values.title,
    summary: values.summary,
    startsOn: values.startsOn,
    returnOn: values.returnOn || null,
    sections: {
      roadmap: values.roadmap
        .filter((step) => step.title.trim())
        .map((step) => ({ title: step.title, from: step.from, to: step.to || undefined })),
      treatment: values.treatment
        .filter((task) => task.title.trim())
        .map((task) => ({
          title: task.title,
          note: optional(task.note),
          timesPerDay: task.timesPerDay === '1' ? undefined : number(task.timesPerDay),
          unlocksOn: task.unlocksOn || undefined,
        })),
      canDo: lines(values.canDo),
      avoid: lines(values.avoid),
      contactIf: lines(values.contactIf),
      checkUp: planned
        ? {
            at: day && time ? zonedToUtc(day, time).toISOString() : '',
            place,
            note: optional(note),
          }
        : undefined,
    },
  };
}

/** Where to show a problem that the schema found. */
export function planField(path: string): string {
  const field = path.replace(/^sections\./, '');
  if (field === 'checkUp.at') return 'checkUp.day';
  // A whole step is wrong when it ends before it begins.
  if (/^roadmap\.\d+$/.test(field)) return `${field}.to`;
  return field.replace(/^(canDo|avoid|contactIf)\.\d+$/, '$1');
}

/** The day after the last step ends, for the next one. */
export function nextStepStart(steps: PlanValues['roadmap']) {
  const last = steps.at(-1);
  return last?.to ? addDays(last.to, 1) : '';
}
