import { z } from 'zod';
import { photoFields } from './member';

const day = z.iso.date();
const instant = z.iso.datetime();

export const reviewStatuses = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;

const sport = z.object({
  id: z.string(),
  name: z.string(),
  /** Also the name of the sport's icon, such as `water-polo`. */
  slug: z.string(),
  category: z.enum(['TEAM', 'INDIVIDUAL']),
});
const team = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['ACADEMY', 'TEAM', 'PROGRAMME']),
  /** The first and last birth year. Null when every age can join. */
  bornFrom: z.number().nullable(),
  bornTo: z.number().nullable(),
});

export const registrationSchema = z.object({
  id: z.string(),
  status: z.enum(reviewStatuses),
  sport,
  team,
  member: z.object({ fullName: z.string(), memberNo: z.string() }),
  outsideAgeGroup: z.boolean(),
  /** Why the club said no, or a message with the approval. */
  note: z.string().nullable(),
  requestedAt: instant,
});

export const sportListSchema = z.object({
  sports: z.array(
    sport.extend({
      ...photoFields,
      /** False for a sport with one training programme and no age groups. */
      hasTeams: z.boolean(),
      /** The only thing to join, for a sport without teams. */
      programmeId: z.string().nullable(),
      /** The member's own team in this sport. */
      playsIn: z.string().nullable(),
    }),
  ),
  /** Requests that the club has not answered yet. */
  waiting: z.array(registrationSchema),
});

export const sportTeamsSchema = z.object({
  sport: sport.extend(photoFields),
  /** Marks the member's own age group. */
  birthYear: z.number(),
  /** The year in which the season starts. Ages are counted in it. */
  year: z.number(),
  teams: z.array(team),
});

export const joinStates = [
  'OPEN',
  'PENDING',
  'ALREADY_IN_TEAM',
  'TEAM_FULL',
  /** The team is for girls or for boys only. */
  'OTHER_GENDER',
  /** Under 18 and no parent has agreed yet. */
  'NEEDS_CONSENT',
] as const;

export const joinOptionsSchema = z.object({
  sport,
  team,
  /** The member first, then their family. */
  people: z.array(
    z.object({
      memberId: z.string(),
      fullName: z.string(),
      memberNo: z.string(),
      birthDate: day,
      age: z.number(),
      you: z.boolean(),
      state: z.enum(joinStates),
      outsideAgeGroup: z.boolean(),
      /** The person asking is this player's parent and can agree now. */
      canConsent: z.boolean(),
    }),
  ),
});

export const createRegistrationSchema = z.object({
  teamId: z.uuid(),
  memberId: z.uuid(),
  /** A parent agrees that the club keeps the data of a player under 18. */
  guardianConsent: z.boolean().default(false),
});

/** An answer from the club. A refusal needs a reason. */
export const reviewSchema = z
  .object({
    approve: z.boolean(),
    note: z.string().trim().max(500).optional(),
  })
  .refine(({ approve, note }) => approve || note, {
    path: ['note'],
    message: 'Say why the request is refused.',
  });
export const reviewQuerySchema = z.object({
  status: z.enum(reviewStatuses).default('PENDING'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** What the club sees when it answers a request. */
export const registrationReviewSchema = registrationSchema.extend({
  requestedBy: z.string(),
  birthDate: day,
  age: z.number(),
  players: z.number(),
  capacity: z.number(),
});
export const registrationReviewPageSchema = z.object({
  items: z.array(registrationReviewSchema),
  next: z.string().nullable(),
});

export type Sport = z.infer<typeof sport>;
export type SportTeam = z.infer<typeof team>;
export type SportList = z.infer<typeof sportListSchema>;
export type SportTeams = z.infer<typeof sportTeamsSchema>;
export type JoinOptions = z.infer<typeof joinOptionsSchema>;
export type JoinState = (typeof joinStates)[number];
export type Registration = z.infer<typeof registrationSchema>;
export type CreateRegistrationInput = z.input<typeof createRegistrationSchema>;
export type RegistrationReview = z.infer<typeof registrationReviewSchema>;
export type ReviewInput = z.infer<typeof reviewSchema>;
export type ReviewQuery = z.infer<typeof reviewQuerySchema>;

/** Age groups go by birth year, not by the exact birthday. */
export function outsideAgeGroup(
  team: { bornFrom: number | null; bornTo: number | null },
  birthDate: string,
): boolean {
  const year = Number(birthDate.slice(0, 4));
  return (
    (team.bornFrom !== null && year < team.bornFrom) || (team.bornTo !== null && year > team.bornTo)
  );
}
