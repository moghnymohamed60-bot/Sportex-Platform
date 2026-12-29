import { z } from 'zod';
import { newPasswordSchema } from './auth';

const instant = z.iso.datetime();
const day = z.iso.date();

/** Lists come in pages. Pass `next` back as `cursor` for the following page. */
export const pageQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const page = <T extends z.ZodType>(item: T) =>
  z.object({ now: instant, items: z.array(item), next: z.string().nullable() });

/** A photo, the text a screen reader says for it, and the blurhash to show while it loads. */
export const photoFields = {
  photoUrl: z.string().nullable(),
  photoAlt: z.string().nullable(),
  photoHash: z.string().nullable(),
};

export const announcementSchema = z.object({
  id: z.string(),
  title: z.string(),
  tag: z.string().nullable(),
  body: z.string(),
  imageUrl: z.string().nullable(),
  imageAlt: z.string().nullable(),
  imageHash: z.string().nullable(),
  eventAt: instant.nullable(),
  eventPlace: z.string().nullable(),
  publishedAt: instant,
});
export const announcementPageSchema = page(announcementSchema);

export const notificationTypes = [
  'RECOVERY_PLAN',
  'TRAINING',
  'MATCH',
  'ANNOUNCEMENT',
  'PAYMENT',
  'BOOKING',
  'FAMILY',
  'REGISTRATION',
  'VISITOR',
  'MEMBERSHIP',
  'TRIP',
  'MEDICAL',
  'COACH_COMMENT',
] as const;
export const notificationSchema = z.object({
  id: z.string(),
  type: z.enum(notificationTypes),
  title: z.string(),
  body: z.string(),
  deepLink: z.string().nullable(),
  read: z.boolean(),
  createdAt: instant,
});
export const notificationPageSchema = page(notificationSchema).extend({ unread: z.number() });

export const drillSchema = z.object({
  /** Wall-clock time at the club, such as 18:15. */
  time: z.string().optional(),
  name: z.string(),
  sets: z.string().optional(),
});
export const sessionSchema = z.object({
  id: z.string(),
  type: z.enum(['COURT', 'GYM', 'MATCH', 'REST']),
  title: z.string(),
  startsAt: instant,
  endsAt: instant,
  location: z.string().nullable(),
  summary: z.string().nullable(),
  drills: z.array(drillSchema),
  teamName: z.string(),
  /** The league fixture, for a match session. */
  match: z.object({ opponent: z.string(), venue: z.enum(['HOME', 'AWAY']) }).nullable(),
});
export const teamRefSchema = z.object({ id: z.string(), name: z.string(), season: z.string() });

export const homeSchema = z.object({
  now: instant,
  today: day,
  memberNo: z.string(),
  photoUrl: z.string().nullable(),
  teams: z.array(teamRefSchema),
  unread: z.number(),
  stories: z.array(announcementSchema),
  latest: announcementSchema.nullable(),
  events: z.array(announcementSchema),
  sessions: z.array(sessionSchema),
  tomorrow: z.array(sessionSchema),
});

export const servicesSchema = z.object({
  now: instant,
  courtSports: z.array(z.string()),
  tripsThisMonth: z.number(),
  membershipEndsOn: day.nullable(),
  family: z.array(z.string()),
  newStories: z.number(),
});

export const scheduleQuerySchema = z.object({ day: day.optional() });
/** One club week, Saturday to Friday. */
export const scheduleSchema = z.object({
  now: instant,
  today: day,
  teams: z.array(teamRefSchema),
  days: z.array(z.object({ day, sessions: z.array(sessionSchema) })).length(7),
});

export const teamQuerySchema = z.object({ team: z.uuid().optional() });
const result = z.object({
  id: z.string(),
  opponent: z.string(),
  startsAt: instant,
  venue: z.enum(['HOME', 'AWAY']),
  round: z.number().nullable(),
  scoreFor: z.number(),
  scoreAgainst: z.number(),
});
export const skillNames = ['attacking', 'defending', 'passing', 'fitness', 'teamwork'] as const;

export const dashboardSchema = z.object({
  now: instant,
  today: day,
  teams: z.array(teamRefSchema),
  /** Null when the member does not play in a team. */
  player: z
    .object({
      team: teamRefSchema,
      fullName: z.string(),
      position: z.string().nullable(),
      shirtNo: z.number().nullable(),
      joinedOn: day,
      attendance: z.object({
        attended: z.number(),
        total: z.number(),
        /** Null before the first counted session. */
        percent: z.number().nullable(),
        months: z.array(z.object({ month: day, attended: z.number(), total: z.number() })),
      }),
      ratings: z.array(
        z.object({ id: z.string(), opponent: z.string(), startsAt: instant, percent: z.number() }),
      ),
      averageRating: z.number().nullable(),
      /** This month's average match rating minus last month's, in percentage points. */
      ratingChange: z.object({ points: z.number(), since: day }).nullable(),
      skills: z
        .object({
          month: day,
          previousMonth: day.nullable(),
          items: z.array(
            z.object({
              name: z.enum(skillNames),
              percent: z.number(),
              change: z.number().nullable(),
            }),
          ),
        })
        .nullable(),
      feedback: z.object({ body: z.string(), coach: z.string(), createdAt: instant }).nullable(),
      lastGames: z.array(result.extend({ points: z.number(), assists: z.number() })),
      upNext: z.array(sessionSchema),
    })
    .nullable(),
});

export const standingsSchema = z.object({
  now: instant,
  teams: z.array(teamRefSchema),
  /** Null when the member has no team or the team plays in no league. */
  league: z
    .object({
      team: teamRefSchema,
      name: z.string(),
      season: z.string(),
      playoffPlaces: z.number(),
      relegationPlaces: z.number(),
      pointsWin: z.number(),
      table: z.array(
        z.object({
          position: z.number(),
          entryId: z.string(),
          name: z.string(),
          shortName: z.string(),
          own: z.boolean(),
          played: z.number(),
          won: z.number(),
          drawn: z.number(),
          lost: z.number(),
          pointsFor: z.number(),
          pointsAgainst: z.number(),
          difference: z.number(),
          points: z.number(),
        }),
      ),
      nextMatch: z
        .object({
          startsAt: instant,
          location: z.string().nullable(),
          venue: z.enum(['HOME', 'AWAY']),
          round: z.number().nullable(),
          opponent: z.string(),
          opponentEntryId: z.string().nullable(),
          lastMeeting: result.nullable(),
        })
        .nullable(),
      results: z.array(
        result.extend({
          topScorer: z.object({ name: z.string(), points: z.number() }).nullable(),
        }),
      ),
      /** Points over the matches in `results`. */
      scorers: z.array(
        z.object({
          playerId: z.string(),
          name: z.string(),
          position: z.string().nullable(),
          points: z.number(),
          you: z.boolean(),
        }),
      ),
    })
    .nullable(),
});

export const relations = [
  'FATHER',
  'MOTHER',
  'SPOUSE',
  'SON',
  'DAUGHTER',
  'BROTHER',
  'SISTER',
] as const;

export const profileSchema = z.object({
  now: instant,
  fullName: z.string(),
  memberNo: z.string(),
  type: z.enum(['MAIN', 'AFFILIATE']),
  birthDate: day,
  age: z.number(),
  photoUrl: z.string().nullable(),
  teams: z.array(teamRefSchema),
  family: z.array(
    z.object({
      id: z.string(),
      fullName: z.string(),
      memberNo: z.string(),
      type: z.enum(['MAIN', 'AFFILIATE']),
      relation: z.enum(relations),
    }),
  ),
  unread: z.number(),
});

export const settingsSchema = z.object({
  notifyTraining: z.boolean(),
  notifyNews: z.boolean(),
  notifyPayments: z.boolean(),
  twoStep: z.boolean(),
});
export const updateSettingsSchema = settingsSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to change.' });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  password: newPasswordSchema,
});
/** Everything the club keeps about someone. Sections and fields are named by the app. */
export const myDataSchema = z.object({
  club: z.string(),
  createdAt: z.string(),
  people: z.array(
    z.object({
      name: z.string(),
      sections: z.record(
        z.string(),
        z.array(
          z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]).optional()),
        ),
      ),
    }),
  ),
});
export type MyData = z.infer<typeof myDataSchema>;

export const deleteAccountSchema = z.object({ password: z.string().min(1).max(128) });

export const photoTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const maxPhotoBytes = 5 * 1024 * 1024;
export const photoUploadSchema = z.object({ contentType: z.enum(photoTypes) });
/** Send `fields`, then the file as `file`, to `url` as a multipart form. */
export const uploadTargetSchema = z.object({
  url: z.string(),
  fields: z.record(z.string(), z.string()),
  key: z.string(),
});
export const setPhotoSchema = z.object({ key: z.string().min(1).max(200) });

export const clubContactSchema = z.object({
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
});

export type Announcement = z.infer<typeof announcementSchema>;
export type AnnouncementPage = z.infer<typeof announcementPageSchema>;
export type AppNotification = z.infer<typeof notificationSchema>;
export type NotificationPage = z.infer<typeof notificationPageSchema>;
export type PageQuery = z.infer<typeof pageQuerySchema>;
export type Session = z.infer<typeof sessionSchema>;
export type TeamRef = z.infer<typeof teamRefSchema>;
export type Home = z.infer<typeof homeSchema>;
export type Services = z.infer<typeof servicesSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type Dashboard = z.infer<typeof dashboardSchema>;
export type Standings = z.infer<typeof standingsSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type PhotoType = (typeof photoTypes)[number];
export type UploadTarget = z.infer<typeof uploadTargetSchema>;
export type ClubContact = z.infer<typeof clubContactSchema>;
