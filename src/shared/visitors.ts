import { z } from 'zod';
import { reviewStatuses } from './sports';

const day = z.iso.date();

/** A visit can be asked for from tomorrow, up to two weeks ahead. */
export const visitDays = 14;

export const visitStatuses = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
  /** The day has passed and nobody came. */
  'EXPIRED',
] as const;

export const createVisitorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[\p{Script=Latin}\p{M}'’. -]+$/u, 'Write the name in English letters.'),
  nameAr: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[\p{Script=Arabic}\p{M}ـ. -]+$/u, 'Write the name in Arabic letters.')
    .optional(),
  birthDate: day,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 -]{6,17}$/, 'Check the phone number.')
    .optional(),
  visitDate: day,
});

export const visitorPassSchema = z.object({
  /** What the QR holds. It can also be typed at the gate. */
  code: z.string(),
  /** A page that shows the pass, for the visitor. */
  shareUrl: z.string(),
});

export const visitorSchema = z.object({
  id: z.string(),
  reference: z.string(),
  name: z.string(),
  nameAr: z.string().nullable(),
  birthDate: day,
  phone: z.string().nullable(),
  visitDate: day,
  status: z.enum(visitStatuses),
  /** The club has answered. */
  answered: z.boolean(),
  /** Why the club refused it. */
  reviewNote: z.string().nullable(),
  invitedBy: z.object({
    fullName: z.string(),
    memberNo: z.string(),
    /** The last day of the membership that covers the visit. */
    memberUntil: day.nullable(),
  }),
  canCancel: z.boolean(),
  /** Only while the pass can be used. */
  pass: visitorPassSchema.nullable(),
});

export const visitorListSchema = z.object({
  now: z.string(),
  /** The days a visit can be asked for. */
  firstDay: day,
  lastDay: day,
  /** Until when the membership lasts. Null when it is not active. */
  memberUntil: day.nullable(),
  items: z.array(visitorSchema),
});

/** What the club sees. The code of the pass stays with the member. */
export const visitorReviewSchema = visitorSchema.omit({ pass: true });
export const visitorReviewPageSchema = z.object({
  items: z.array(visitorReviewSchema),
  next: z.string().nullable(),
});
export const visitorReviewQuerySchema = z.object({
  status: z.enum([...reviewStatuses, 'COMPLETED']).default('PENDING'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const gateCodeSchema = z.object({ code: z.string().trim().min(1).max(100) });
/** Who stands at the gate. Entry is a second step, after looking at the person's ID. */
export const gateVisitSchema = z.object({
  reference: z.string(),
  name: z.string(),
  nameAr: z.string().nullable(),
  birthDate: day,
  visitDate: day,
  invitedBy: z.object({ fullName: z.string(), memberNo: z.string() }),
  enteredAt: z.string().nullable(),
});

export type CreateVisitorInput = z.infer<typeof createVisitorSchema>;
export type Visitor = z.infer<typeof visitorSchema>;
export type VisitorList = z.infer<typeof visitorListSchema>;
export type VisitorReview = z.infer<typeof visitorReviewSchema>;
export type VisitorReviewQuery = z.infer<typeof visitorReviewQuerySchema>;
export type VisitStatus = (typeof visitStatuses)[number];
export type GateCodeInput = z.infer<typeof gateCodeSchema>;
export type GateVisit = z.infer<typeof gateVisitSchema>;
