import { z } from 'zod';

const day = z.iso.date();
const instant = z.iso.datetime();
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time such as 17:30.');
const named = z.object({ id: z.string(), name: z.string() });

// ---- Players and teams

export const adminTeamSchema = named.extend({
  sport: z.string(),
  bornFrom: z.number().nullable(),
  bornTo: z.number().nullable(),
  coach: named.nullable(),
  players: z.number(),
  capacity: z.number(),
  onHold: z.number(),
  /** Days of the week with training in the next two weeks. 0 is Sunday. */
  trainingDays: z.array(z.number()),
  place: z.string().nullable(),
});
export const adminTeamsSchema = z.object({
  teams: z.array(adminTeamSchema),
  coaches: z.array(named),
});
export const adminTeamPageSchema = z.object({
  team: adminTeamSchema,
  players: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      memberNo: z.string(),
      age: z.number(),
      shirtNo: z.number().nullable(),
      outsideAge: z.boolean(),
      onHold: z.boolean(),
    }),
  ),
  /** The next age group of the same sport. */
  next: named.nullable(),
  /** Other teams of the sport, with the places that are left. */
  others: z.array(named.extend({ free: z.number() })),
});
export const movePlayerSchema = z.object({ teamId: z.uuid() });
export const saveTeamSchema = z.object({
  coachId: z.uuid().nullable(),
  capacity: z.number().int().min(1).max(200),
});

// ---- Bookings and maintenance

export const adminFacilitiesSchema = z.object({
  now: instant,
  today: day,
  places: z.array(named.extend({ kind: z.enum(['COURT', 'FACILITY']) })),
  bookings: z.array(
    z.object({
      id: z.string(),
      court: z.string(),
      member: z.string(),
      memberNo: z.string(),
      startsAt: instant,
      endsAt: instant,
      depositPiastres: z.number(),
      /** What is left to pay at the club. */
      restPiastres: z.number(),
      reviewed: z.boolean(),
    }),
  ),
  maintenance: z.array(
    z.object({
      id: z.string(),
      place: z.string(),
      startsAt: instant,
      endsAt: instant,
      details: z.string(),
    }),
  ),
});
export const scheduleMaintenanceSchema = z
  .object({
    placeId: z.uuid('Choose a place.'),
    day,
    from: clockTime,
    to: clockTime,
    details: z.string().trim().min(5, 'Say what will be done.').max(500),
  })
  .refine(({ from, to }) => to > from, {
    path: ['to'],
    message: 'The end must be after the start.',
  });
export const clubCancelBookingSchema = z.object({
  reason: z.string().trim().min(5, 'Write a short reason.').max(200),
});

export type AdminTeam = z.infer<typeof adminTeamSchema>;
export type AdminTeams = z.infer<typeof adminTeamsSchema>;
export type AdminTeamPage = z.infer<typeof adminTeamPageSchema>;
export type SaveTeamInput = z.infer<typeof saveTeamSchema>;
export type AdminFacilities = z.infer<typeof adminFacilitiesSchema>;
export type ScheduleMaintenanceInput = z.infer<typeof scheduleMaintenanceSchema>;
