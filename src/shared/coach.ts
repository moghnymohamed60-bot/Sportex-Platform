import { z } from 'zod';
import { sessionSchema, teamRefSchema } from './member';

const instant = z.iso.datetime();
const day = z.iso.date();
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time such as 17:30.');
const venue = z.enum(['HOME', 'AWAY']);

/** All that a coach learns about a player's health. */
export const clearanceStatuses = ['CLEARED', 'MEDICAL_HOLD'] as const;
const clearance = z.enum(clearanceStatuses);

const base = z.object({
  now: instant,
  today: day,
  /** The teams of this coach. `team` is the one the answer is about. */
  teams: z.array(teamRefSchema),
  team: teamRefSchema.nullable(),
});

const leagueRowSchema = z.object({
  name: z.string(),
  season: z.string(),
  position: z.number(),
  of: z.number(),
  won: z.number(),
  drawn: z.number(),
  lost: z.number(),
  points: z.number(),
  difference: z.number(),
});
const matchBase = z.object({
  id: z.string(),
  opponent: z.string(),
  /** The letters on the badge of each side. */
  opponentShort: z.string(),
  teamShort: z.string(),
  startsAt: instant,
  location: z.string().nullable(),
  venue,
  round: z.number().nullable(),
});
const played = matchBase.extend({ scoreFor: z.number(), scoreAgainst: z.number() });

const holdSchema = z.object({
  playerId: z.string(),
  name: z.string(),
  since: instant,
});
export const coachHomeSchema = base.extend({
  coach: z.string(),
  players: z.number(),
  onHold: z.array(holdSchema),
  nextSession: sessionSchema.nullable(),
  /** Over the last seven days. Null when no attendance was taken. */
  attendancePercent: z.number().nullable(),
  nextMatch: matchBase.nullable(),
  /** The match whose result is missing, or else the next one. */
  toRecord: matchBase.nullable(),
  league: leagueRowSchema.nullable(),
});

export const coachPlanSchema = base.extend({
  players: z.number(),
  days: z.array(z.object({ day, sessions: z.array(sessionSchema) })).length(7),
  /** Teams of the league, for a match. */
  opponents: z.array(z.object({ id: z.string(), name: z.string() })),
});

export const coachPlanQuerySchema = z.object({ team: z.uuid().optional(), day: day.optional() });

export const sessionTypes = ['COURT', 'GYM', 'MATCH', 'REST'] as const;
export const createSessionSchema = z
  .object({
    teamId: z.uuid(),
    type: z.enum(sessionTypes),
    title: z.string().trim().min(2).max(80),
    day,
    /** Not needed for a rest day. */
    from: clockTime.optional(),
    to: clockTime.optional(),
    location: z.string().trim().max(80).optional(),
    /** One of the club's own places. Nobody else can use it at that time. */
    facilityId: z.uuid().optional(),
    drills: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(60),
          minutes: z.number().int().min(1).max(180).optional(),
        }),
      )
      .max(12)
      .default([]),
    note: z.string().trim().max(300).optional(),
    notify: z.boolean().default(true),
    /** For a match. */
    opponentId: z.uuid().optional(),
    venue: venue.optional(),
  })
  .superRefine((value, ctx) => {
    const need = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (value.type === 'REST') return;
    if (!value.from) need('from', 'Choose when it starts.');
    if (!value.to) need('to', 'Choose when it ends.');
    if (value.from && value.to && value.to <= value.from)
      need('to', 'The end must be after the start.');
    if (!value.location && !value.facilityId) need('location', 'Enter the place.');
    if (value.type !== 'MATCH') return;
    if (!value.opponentId) need('opponentId', 'Choose the opponent.');
    if (!value.venue) need('venue', 'Choose home or away.');
  });
/** A session of the coach, as it can be changed. Null while it can't be. */
export const coachSessionSchema = z.object({
  now: instant,
  today: day,
  team: teamRefSchema,
  session: sessionSchema,
  facilityId: z.string().nullable(),
  /** It has not started yet. */
  open: z.boolean(),
});

export const placesQuerySchema = z.object({
  day,
  from: clockTime,
  to: clockTime,
  /** The session that is being changed does not stand in its own way. */
  except: z.uuid().optional(),
});
/** The club's halls, gym and pool, and whether each is free at one time. */
export const placesSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      state: z.enum(['FREE', 'BOOKED', 'MAINTENANCE']),
    }),
  ),
});
export const sessionAddedSchema = z.object({ session: sessionSchema, notified: z.number() });

export const attendanceMarks = ['ATTENDED', 'ABSENT'] as const;
export const attendanceQuerySchema = z.object({
  team: z.uuid().optional(),
  session: z.uuid().optional(),
});
const sessionRef = z.object({ id: z.string(), title: z.string(), startsAt: instant });
export const coachAttendanceSchema = base.extend({
  /** Sessions up to today, newest first. */
  sessions: z.array(sessionRef),
  session: sessionRef.nullable(),
  players: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      shirtNo: z.number().nullable(),
      /** On medical hold when the session starts. Excused, unless the coach gave a reason. */
      excused: z.boolean(),
      mark: z.enum(attendanceMarks).nullable(),
    }),
  ),
});
export const saveAttendanceSchema = z.object({
  marks: z
    .array(
      z.object({
        playerId: z.uuid(),
        status: z.enum(attendanceMarks),
        /** Why a player on medical hold is marked all the same. */
        reason: z.string().trim().min(5).max(300).optional(),
      }),
    )
    .max(200),
});
export const attendanceSavedSchema = z.object({
  session: sessionRef,
  attended: z.number(),
  absent: z.number(),
  excused: z.number(),
});

const playerRef = z.object({
  id: z.string(),
  name: z.string(),
  shirtNo: z.number().nullable(),
  position: z.string().nullable(),
  status: clearance,
  attendancePercent: z.number().nullable(),
  age: z.number(),
  matches: z.number(),
  points: z.number(),
  assists: z.number(),
  averageRating: z.number().nullable(),
});
export const coachPlayersSchema = base.extend({ players: z.array(playerRef) });

export const coachSquadSchema = base.extend({
  coach: z.string(),
  players: z.array(playerRef),
  league: leagueRowSchema.nullable(),
  attendancePercent: z.number().nullable(),
  averageRating: z.number().nullable(),
  /** Attendance this month minus last month. */
  attendanceChange: z.number().nullable(),
  /** Sessions that took place, and matches with a result. */
  sessions: z.number(),
  matches: z.number(),
  upNext: z.array(sessionSchema),
});

const count = z.number().int().min(0).max(200);
export const statsSchema = z
  .object({
    minutes: z.number().int().min(0).max(100),
    points: count,
    rebounds: count,
    assists: count,
    steals: count,
    turnovers: count,
    fieldGoalsMade: count,
    fieldGoalsTried: count,
    threesMade: count,
    threesTried: count,
    freeThrowsMade: count,
    freeThrowsTried: count,
  })
  .superRefine((stats, ctx) => {
    const atMost = (path: keyof typeof stats, limit: keyof typeof stats, message: string) => {
      if (stats[path] > stats[limit]) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    const tries = 'Made shots can’t be more than attempts.';
    atMost('fieldGoalsMade', 'fieldGoalsTried', tries);
    atMost('threesMade', 'threesTried', tries);
    atMost('freeThrowsMade', 'freeThrowsTried', tries);
    const inGoals = '3-pointers are part of the field goals.';
    atMost('threesMade', 'fieldGoalsMade', inGoals);
    atMost('threesTried', 'fieldGoalsTried', inGoals);
  });
const stars = z.number().int().min(1).max(5);
export const ratingSchema = z.object({ effort: stars, skill: stars, teamwork: stars });

/** A session the coach can rate. A match also has numbers. */
export const ratedSessionSchema = z.object({
  sessionId: z.string(),
  title: z.string(),
  startsAt: instant,
  match: played.nullable(),
  stats: statsSchema.nullable(),
  rating: ratingSchema.nullable(),
});
export const coachPlayerSchema = z.object({
  now: instant,
  today: day,
  team: teamRefSchema,
  id: z.string(),
  name: z.string(),
  shirtNo: z.number().nullable(),
  position: z.string().nullable(),
  attendancePercent: z.number().nullable(),
  averageRating: z.number().nullable(),
  sessions: z.number(),
  health: z.object({
    status: clearance,
    /** The day of the last check, or the day the hold began. */
    since: instant.nullable(),
    doctor: z.string().nullable(),
  }),
  /** The last five matches, newest first, and today's sessions. */
  rateable: z.array(ratedSessionSchema),
  lastComment: z.object({ body: z.string(), createdAt: instant }).nullable(),
});
export const saveAnalyticsSchema = z
  .object({
    sessionId: z.uuid(),
    stats: statsSchema.optional(),
    rating: ratingSchema.optional(),
    comment: z.string().trim().min(1).max(1000).optional(),
  })
  .refine((value) => value.stats || value.rating || value.comment, {
    message: 'Nothing to save.',
  });

export const bodyAreas = [
  'ANKLE',
  'KNEE',
  'THIGH',
  'SHOULDER',
  'WRIST_HAND',
  'BACK',
  'HEAD',
  'OTHER',
] as const;
export const bodySides = ['LEFT', 'RIGHT', 'BOTH'] as const;
/** Areas for which the coach is asked left, right or both. */
export const hasSide = (area: BodyArea) => area !== 'BACK' && area !== 'HEAD' && area !== 'OTHER';
export const injuryFormSchema = z.object({
  now: instant,
  today: day,
  player: z.object({ id: z.string(), name: z.string(), shirtNo: z.number().nullable() }),
  status: clearance,
  doctor: z.string().nullable(),
  /** When it can have happened: now first, then the sessions of the last seven days. */
  moments: z.array(
    z.object({ sessionId: z.string().nullable(), title: z.string().nullable(), at: instant }),
  ),
});
export const reportInjurySchema = z
  .object({
    bodyArea: z.enum(bodyAreas),
    side: z.enum(bodySides).optional(),
    painLevel: z.number().int().min(0).max(10),
    description: z.string().trim().min(10, 'Write a few words for the doctor.').max(2000),
    /** Empty means now. */
    happenedAt: instant.optional(),
    sessionId: z.uuid().optional(),
    stopTraining: z.boolean(),
  })
  .refine((value) => value.side || !hasSide(value.bodyArea), {
    path: ['side'],
    message: 'Choose the side.',
  });
/** The report itself is never sent back to the coach. */
export const injurySentSchema = z.object({
  sentAt: instant,
  doctor: z.string().nullable(),
  status: clearance,
});

export const coachResultsSchema = base.extend({
  league: leagueRowSchema.nullable(),
  nextMatch: matchBase.nullable(),
  /** Matches that began and still have no result, oldest first. */
  missing: z.array(matchBase),
  results: z.array(played),
});
const scorerSchema = z.object({
  playerId: z.uuid(),
  points: z.number().int().min(0).max(200),
  /** Left as they are when they are not sent. */
  assists: count.optional(),
});
export const coachMatchSchema = z.object({
  now: instant,
  today: day,
  team: teamRefSchema,
  match: matchBase.extend({
    scoreFor: z.number().nullable(),
    scoreAgainst: z.number().nullable(),
  }),
  /** League points for each outcome. Null outside a league. */
  rule: z.object({ win: z.number(), draw: z.number(), loss: z.number() }).nullable(),
  scorers: z.array(scorerSchema),
  playerOfMatchId: z.string().nullable(),
  note: z.string().nullable(),
  players: z.array(z.object({ id: z.string(), name: z.string(), shirtNo: z.number().nullable() })),
});
const score = z.number().int().min(0).max(300);
export const recordResultSchema = z
  .object({
    scoreFor: score,
    scoreAgainst: score,
    scorers: z.array(scorerSchema).max(30),
    playerOfMatchId: z.uuid().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine(({ scoreFor, scorers }, ctx) => {
    if (new Set(scorers.map((s) => s.playerId)).size < scorers.length)
      ctx.addIssue({ code: 'custom', path: ['scorers'], message: 'A player is listed twice.' });
    if (scorers.reduce((sum, s) => sum + s.points, 0) > scoreFor)
      ctx.addIssue({
        code: 'custom',
        path: ['scorers'],
        message: 'The scorers have more points than the team.',
      });
  });
export const resultSavedSchema = z.object({ match: played, league: leagueRowSchema.nullable() });

export type CoachHome = z.infer<typeof coachHomeSchema>;
export type CoachPlan = z.infer<typeof coachPlanSchema>;
export type SessionType = (typeof sessionTypes)[number];
export type CreateSessionInput = z.output<typeof createSessionSchema>;
export type SessionAdded = z.infer<typeof sessionAddedSchema>;
export type CoachSession = z.infer<typeof coachSessionSchema>;
export type PlacesQuery = z.infer<typeof placesQuerySchema>;
export type Places = z.infer<typeof placesSchema>;
export type CoachSquad = z.infer<typeof coachSquadSchema>;
export type PlayerRow = CoachPlayers['players'][number];
export type AttendanceMark = (typeof attendanceMarks)[number];
export type CoachAttendance = z.infer<typeof coachAttendanceSchema>;
export type SaveAttendanceInput = z.infer<typeof saveAttendanceSchema>;
export type AttendanceSaved = z.infer<typeof attendanceSavedSchema>;
export type CoachPlayers = z.infer<typeof coachPlayersSchema>;
export type CoachPlayer = z.infer<typeof coachPlayerSchema>;
export type RatedSession = z.infer<typeof ratedSessionSchema>;
export type PlayerStats = z.infer<typeof statsSchema>;
export type PlayerRating = z.infer<typeof ratingSchema>;
export type SaveAnalyticsInput = z.infer<typeof saveAnalyticsSchema>;
export type BodyArea = (typeof bodyAreas)[number];
export type BodySide = (typeof bodySides)[number];
export type InjuryForm = z.infer<typeof injuryFormSchema>;
export type ReportInjuryInput = z.infer<typeof reportInjurySchema>;
export type InjurySent = z.infer<typeof injurySentSchema>;
export type CoachResults = z.infer<typeof coachResultsSchema>;
export type CoachMatch = z.infer<typeof coachMatchSchema>;
export type RecordResultInput = z.infer<typeof recordResultSchema>;
export type ResultSaved = z.infer<typeof resultSavedSchema>;
export type LeagueRow = z.infer<typeof leagueRowSchema>;
export type MatchRef = z.infer<typeof matchBase>;
