import { addDays, type BodyArea, type BodySide, type PlanDraft } from '@/shared';

interface Injury {
  bodyArea: BodyArea;
  side: BodySide | null;
  severity: string | null;
  /** The same area was hurt before. */
  repeat: boolean;
  today: string;
}
interface Guide {
  name: string;
  tasks: PlanDraft['sections']['treatment'];
  canDo: string[];
  avoid: string[];
  /** Checked before the player is cleared. */
  check: string;
  contactIf: string[];
}

const ice = { title: 'Ice, 15 minutes', note: 'Wrap the ice in a towel', timesPerDay: 3 };
const worse = ['The pain gets worse', 'The swelling grows after two days'];
const leg = {
  canDo: ['Walk short distances if it does not hurt', 'Train the upper body sitting down'],
  avoid: ['Running and jumping', 'Playing through pain'],
  contactIf: [...worse, 'The player can’t put weight on the leg'],
};
const arm = {
  canDo: ['Walk and cycle on a home trainer', 'Train the legs without weights in the hands'],
  avoid: ['Throwing and lifting', 'Leaning on the arm'],
  contactIf: [...worse, 'The hand feels numb or cold'],
};
const guides: Record<BodyArea, Guide> = {
  ANKLE: {
    ...leg,
    name: 'ankle',
    tasks: [ice, { title: 'Balance exercises', note: 'Next to a wall, 5 minutes', timesPerDay: 2 }],
    check: 'Balance on one leg and a hop without pain',
  },
  KNEE: {
    ...leg,
    name: 'knee',
    tasks: [ice, { title: 'Straight-leg raises, 3 × 10', timesPerDay: 2 }],
    check: 'Full bend and a squat without pain',
  },
  THIGH: {
    ...leg,
    name: 'thigh',
    tasks: [ice, { title: 'Gentle stretching', note: 'Stop when it hurts', timesPerDay: 2 }],
    check: 'A sprint without pain',
  },
  SHOULDER: {
    ...arm,
    name: 'shoulder',
    tasks: [ice, { title: 'Pendulum exercise, 2 minutes', timesPerDay: 3 }],
    check: 'Full reach above the head without pain',
  },
  WRIST_HAND: {
    ...arm,
    name: 'wrist or hand',
    tasks: [ice, { title: 'Open and close the hand, 3 × 10', timesPerDay: 3 }],
    check: 'A firm grip and a push without pain',
  },
  BACK: {
    name: 'back',
    tasks: [
      { title: 'Warmth, 15 minutes', timesPerDay: 2 },
      { title: 'A short walk', note: '10 minutes', timesPerDay: 3 },
    ],
    canDo: ['Keep moving gently', 'Walk'],
    avoid: ['Lifting', 'Sitting for more than an hour', 'Twisting'],
    check: 'Bending and turning without pain',
    contactIf: [...worse, 'A leg feels numb or weak'],
  },
  HEAD: {
    name: 'head',
    tasks: [
      { title: 'Rest in a quiet room', note: 'Little screen time in the first two days' },
      { title: 'Write down headaches', timesPerDay: 2 },
    ],
    canDo: ['Short, easy walks when there are no symptoms'],
    avoid: ['Every sport until the doctor agrees', 'Being alone in the first 24 hours'],
    check: 'No symptoms at rest and after each step of light exercise',
    contactIf: ['Headache gets worse', 'Vomiting, confusion or unusual sleepiness', 'A seizure'],
  },
  OTHER: {
    name: 'injury',
    tasks: [ice],
    canDo: ['Light movement without pain'],
    avoid: ['Training until the check-up', 'Playing through pain'],
    check: 'Sport movements without pain',
    contactIf: worse,
  },
};
const WEEKS: Record<string, number> = { Mild: 1, Moderate: 3, Severe: 6 };
const sides: Record<BodySide, string> = { LEFT: 'left ', RIGHT: 'right ', BOTH: '' };

/**
 * A starting point from the club's standard steps for this area. Fixed rules, no diagnosis:
 * the doctor reads it, changes it and decides.
 */
export function suggestPlan({ bodyArea, side, severity, repeat, today }: Injury): PlanDraft {
  const guide = guides[bodyArea];
  const usual = WEEKS[severity ?? 'Moderate'] ?? 3;
  const days = Math.max(bodyArea === 'HEAD' ? 14 : 7, Math.ceil(usual * 7 * (repeat ? 1.5 : 1)));
  const at = (share: number) => addDays(today, Math.round(days * share));
  const name = side ? `${sides[side]}${guide.name}` : guide.name;
  return {
    title: guide.name === 'injury' ? 'Your recovery plan' : `Your ${name} recovery plan`,
    summary: '',
    startsOn: today,
    returnOn: at(1),
    sections: {
      roadmap: [
        { title: 'Rest and protect', from: today, to: at(0.3) },
        { title: 'Guided physiotherapy', from: addDays(at(0.3), 1), to: at(0.7) },
        { title: 'Light training with the physiotherapist', from: addDays(at(0.7), 1), to: at(1) },
      ],
      treatment: guide.tasks,
      canDo: guide.canDo,
      avoid: guide.avoid,
      contactIf: guide.contactIf,
    },
  };
}

/** The same in three lines, for the doctor. */
export const suggestionPoints = (injury: Injury) => {
  const plan = suggestPlan(injury);
  return {
    returnOn: plan.returnOn as string,
    treatment: plan.sections.treatment.map(({ title }) => title),
    check: guides[injury.bodyArea].check,
  };
};
