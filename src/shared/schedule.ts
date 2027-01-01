import { z } from 'zod';
import { teamRefSchema } from './member';

const day = z.iso.date();
const instant = z.iso.datetime();
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time such as 17:30.');
const named = z.object({ id: z.string(), name: z.string() });
const place = named;

const endsLater = {
  path: ['to'],
  message: 'The end must be after the start.',
};

// ---- One week of the whole club

export const sessionStates = ['UPCOMING', 'NOW', 'DONE', 'CANCELLED'] as const;
export const adminSessionSchema = z.object({
  id: z.string(),
  team: named,
  type: z.enum(['COURT', 'GYM', 'MATCH']),
  title: z.string(),
  startsAt: instant,
  endsAt: instant,
  place: z.string().nullable(),
  facilityId: z.string().nullable(),
  state: z.enum(sessionStates),
  /** Null until the coach takes the attendance. */
  attendance: z.object({ attended: z.number(), total: z.number() }).nullable(),
  match: z
    .object({
      opponent: z.string(),
      scoreFor: z.number().nullable(),
      scoreAgainst: z.number().nullable(),
    })
    .nullable(),
  /** It comes from the weekly plan of a season, so a change can cover every week. */
  weekly: z.boolean(),
});
export const adminWeekQuerySchema = z.object({ day: day.optional(), sport: z.uuid().optional() });
export const adminWeekSchema = z.object({
  now: instant,
  today: day,
  /** The Saturday the week starts with. */
  from: day,
  sports: z.array(named),
  sport: z.string().nullable(),
  sessions: z.array(adminSessionSchema),
});
export const adjustPageSchema = z.object({
  today: day,
  session: adminSessionSchema,
  coach: z.string().nullable(),
  places: z.array(place),
});
export const adjustSessionSchema = z
  .object({
    day,
    from: clockTime,
    to: clockTime,
    /** Null keeps a place that is not one of the club's own. */
    facilityId: z.uuid().nullable(),
    /** Every week from this one on, with the same day of the week. */
    everyWeek: z.boolean().default(false),
  })
  .refine(({ from, to }) => to > from, endsLater);

// ---- Seasons

/** The most training times a team can have in a week. */
export const WEEKLY_MOST = 14;
export const seasonPlanStates = ['NONE', 'DRAFT', 'READY', 'PUBLISHED'] as const;
const breakSchema = z.object({ name: z.string(), startsOn: day, endsOn: day });
const seasonSchema = z.object({
  id: z.string(),
  name: z.string(),
  startsOn: day,
  endsOn: day,
  breaks: z.array(breakSchema),
});
const weeklySchema = z.object({
  id: z.string(),
  /** 0 is Sunday. */
  weekday: z.number(),
  from: z.string(),
  to: z.string(),
  title: z.string(),
  type: z.enum(['COURT', 'GYM']),
  place: place.nullable(),
  coach: z.string().nullable(),
  /** Another team has the same place at that time. */
  clash: z.boolean(),
});
export const seasonClashSchema = z.object({
  kind: z.enum(['PLACE', 'COACH']),
  weekday: z.number(),
  from: z.string(),
  to: z.string(),
  /** The place or the coach that is needed twice. */
  name: z.string(),
  rows: z.array(z.object({ id: z.string(), team: named })).length(2),
});
export const calendarStates = ['TRAINING', 'MATCH', 'CANCELLED', 'BREAK'] as const;
export const seasonPageSchema = z.object({
  now: instant,
  today: day,
  seasons: z.array(seasonSchema),
  season: seasonSchema.nullable(),
  sports: z.array(named),
  sport: named.nullable(),
  teams: z.array(
    named.extend({
      coach: z.string().nullable(),
      status: z.enum(seasonPlanStates),
      sessionsAWeek: z.number(),
    }),
  ),
  /** The team whose week is shown. */
  team: named
    .extend({
      coach: z.string().nullable(),
      planId: z.string().nullable(),
      status: z.enum(seasonPlanStates),
      week: z.array(weeklySchema),
    })
    .nullable(),
  /** Of every team in this sport. */
  numbers: z.object({ trainings: z.number(), matches: z.number(), hours: z.number() }),
  clashes: z.array(seasonClashSchema),
  calendar: z.array(
    z.object({
      day,
      state: z.enum(calendarStates),
      /** Set when it is a real session that can be opened. */
      sessionId: z.string().nullable(),
      title: z.string(),
      from: z.string().nullable(),
    }),
  ),
  places: z.array(place),
  /** What every other team of the club has in its week, in any sport. */
  others: z.array(
    z.object({
      id: z.string(),
      weekday: z.number(),
      from: z.string(),
      to: z.string(),
      team: z.string(),
      coach: z.string().nullable(),
      place: place.nullable(),
    }),
  ),
});
export const seasonQuerySchema = z.object({
  season: z.uuid().optional(),
  sport: z.uuid().optional(),
  team: z.uuid().optional(),
});
export const saveSeasonSchema = z
  .object({
    name: z.string().trim().min(3, 'Write a name.').max(80),
    startsOn: day,
    endsOn: day,
    breaks: z
      .array(
        z.object({
          name: z.string().trim().min(2, 'Write a name.').max(80),
          startsOn: day,
          endsOn: day,
        }),
      )
      .max(10),
  })
  .superRefine(({ startsOn, endsOn, breaks }, ctx) => {
    const add = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });
    if (endsOn <= startsOn) add(['endsOn'], 'The season ends before it starts.');
    if (Date.parse(endsOn) - Date.parse(startsOn) > 370 * 86_400_000) {
      add(['endsOn'], 'A season is one year at most.');
    }
    breaks.forEach((pause, index) => {
      if (pause.endsOn < pause.startsOn) {
        add(['breaks', index, 'endsOn'], 'The break ends before it starts.');
      } else if (pause.startsOn < startsOn || pause.endsOn > endsOn) {
        add(['breaks', index, 'startsOn'], 'The break is outside the season.');
      }
    });
  });
export const weeklyCourtSchema = z.object({ facilityId: z.uuid() });
export const remindCoachSchema = z.object({ teamId: z.uuid(), seasonId: z.uuid() });

/** The coach's side of a season. */
export const coachSeasonSchema = z.object({
  now: instant,
  today: day,
  teams: z.array(teamRefSchema),
  team: teamRefSchema.nullable(),
  season: seasonSchema.nullable(),
  status: z.enum(seasonPlanStates),
  week: z.array(weeklySchema),
  clashes: z.array(seasonClashSchema),
  places: z.array(place),
});
const weeklyFields = {
  from: clockTime,
  to: clockTime,
  title: z.string().trim().min(2, 'Write what you train.').max(80),
  type: z.enum(['COURT', 'GYM']),
  facilityId: z.uuid('Choose a place.'),
};
const weekday = z.number().int().min(0).max(6);
export const saveSeasonPlanSchema = z.object({
  teamId: z.uuid(),
  seasonId: z.uuid(),
  /** True hands the plan to the club's office. */
  ready: z.boolean(),
  sessions: z
    .array(z.object({ weekday, ...weeklyFields }).refine(({ from, to }) => to > from, endsLater))
    .min(1, 'Add at least one session.')
    .max(WEEKLY_MOST),
});
/** The office puts one training time on one or more days of a team's week. */
export const addWeeklySchema = z
  .object({
    teamId: z.uuid(),
    seasonId: z.uuid(),
    weekdays: z.array(weekday).min(1, 'Choose at least one day.').max(7),
    ...weeklyFields,
  })
  .refine(({ from, to }) => to > from, endsLater);
export const changeWeeklySchema = z
  .object({ weekday, ...weeklyFields })
  .refine(({ from, to }) => to > from, endsLater);

export type AdminSession = z.infer<typeof adminSessionSchema>;
export type AdminWeek = z.infer<typeof adminWeekSchema>;
export type AdminWeekQuery = z.infer<typeof adminWeekQuerySchema>;
export type AdjustPage = z.infer<typeof adjustPageSchema>;
export type AdjustSessionInput = z.infer<typeof adjustSessionSchema>;
export type Season = z.infer<typeof seasonSchema>;
export type SeasonPage = z.infer<typeof seasonPageSchema>;
export type SeasonQuery = z.infer<typeof seasonQuerySchema>;
export type SeasonClash = z.infer<typeof seasonClashSchema>;
export type SeasonPlanState = (typeof seasonPlanStates)[number];
export type SaveSeasonInput = z.infer<typeof saveSeasonSchema>;
export type WeeklySession = z.infer<typeof weeklySchema>;
export type AddWeeklyInput = z.infer<typeof addWeeklySchema>;
export type ChangeWeeklyInput = z.infer<typeof changeWeeklySchema>;
export type RemindCoachInput = z.infer<typeof remindCoachSchema>;
export type CoachSeason = z.infer<typeof coachSeasonSchema>;
export type SaveSeasonPlanInput = z.infer<typeof saveSeasonPlanSchema>;
