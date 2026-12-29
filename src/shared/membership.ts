import { z } from 'zod';
import { paymentAttemptSchema, returnToSchema } from './booking';
import { photoTypes } from './member';
import { reviewStatuses } from './sports';
import { addDays } from '../lib/time';

const day = z.iso.date();
const instant = z.iso.datetime();
const memberType = z.enum(['MAIN', 'AFFILIATE']);
const period = z.object({ startsOn: day, endsOn: day });

/** An affiliate can ask to become a main member from this age. */
export const mainMemberAge = 21;
export const renewalMethods = ['CARD', 'WALLET', 'AT_CLUB'] as const;

export const documentTypes = [
  'NATIONAL_ID_FRONT',
  'NATIONAL_ID_BACK',
  'BIRTH_CERTIFICATE',
  'BACHELOR_DEGREE',
  'FATHER_ID_FRONT',
  'FATHER_ID_BACK',
  'MOTHER_ID_FRONT',
  'MOTHER_ID_BACK',
] as const;
export const documentFileTypes = [...photoTypes, 'application/pdf'] as const;
export const maxDocumentBytes = 5 * 1024 * 1024;

export const documentSchema = z.object({
  id: z.string(),
  type: z.enum(documentTypes),
  fileName: z.string(),
  sizeBytes: z.number(),
});
const switchRequestSchema = z.object({
  reference: z.string(),
  status: z.enum(reviewStatuses),
  submittedAt: instant,
  documents: z.number(),
  note: z.string().nullable(),
});

export const membershipOverviewSchema = z.object({
  today: day,
  fullName: z.string(),
  memberNo: z.string(),
  type: memberType,
  birthDate: day,
  memberSince: day,
  /** The current or last period. Null when there has never been one. */
  period: period.nullable(),
  /** The end of a period that is paid and has not begun. */
  renewedUntil: day.nullable(),
  /** The main member of this person's family. */
  linkedTo: z.object({ fullName: z.string(), memberNo: z.string() }).nullable(),
  family: z.array(z.string()),
  annualFeePiastres: z.number().nullable(),
  lastPayment: z.object({ paidAt: instant, amountPiastres: z.number() }).nullable(),
  /** A renewal that waits for money at the club's desk. */
  owed: z.object({ renewalId: z.string(), amountPiastres: z.number() }).nullable(),
  /** Whether this person may ask to become a main member now. */
  canSwitch: z.boolean(),
  switchRequest: switchRequestSchema.nullable(),
});

export const renewalOptionsSchema = z.object({
  people: z.array(
    z.object({
      memberId: z.string(),
      fullName: z.string(),
      memberNo: z.string(),
      type: memberType,
      relation: z.string().nullable(),
      /** Set when the next period is already paid, so there is nothing to renew. */
      renewedUntil: day.nullable(),
      plans: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          months: z.number(),
          pricePiastres: z.number(),
          period,
        }),
      ),
    }),
  ),
});

export const createRenewalSchema = z.object({
  items: z
    .array(z.object({ memberId: z.uuid(), planId: z.uuid() }))
    .min(1)
    .max(20)
    .refine((items) => new Set(items.map((item) => item.memberId)).size === items.length, {
      message: 'Each person can be renewed once.',
    }),
  method: z.enum(renewalMethods),
  returnTo: returnToSchema.default('app'),
});
export const payRenewalSchema = createRenewalSchema.pick({ method: true, returnTo: true });

export const renewalSchema = z.object({
  id: z.string(),
  /** True once the money has arrived and the new periods count. */
  completed: z.boolean(),
  paidBy: z.string(),
  people: z.array(
    period.extend({
      memberId: z.string(),
      fullName: z.string(),
      memberNo: z.string(),
      plan: z.string(),
      pricePiastres: z.number(),
    }),
  ),
  amountPiastres: z.number(),
  payment: paymentAttemptSchema.nullable(),
});

export const membershipSwitchSchema = z.object({
  fullName: z.string(),
  memberNo: z.string(),
  type: memberType,
  canSwitch: z.boolean(),
  /** Files that are attached and not sent yet. */
  documents: z.array(documentSchema),
  request: switchRequestSchema.nullable(),
});
export const uploadDocumentSchema = z.object({
  type: z.enum(documentTypes),
  fileName: z.string().trim().min(1).max(150),
  contentType: z.enum(documentFileTypes),
});
export const documentUploadSchema = z.object({
  id: z.string(),
  target: z.object({
    url: z.string(),
    fields: z.record(z.string(), z.string()),
    key: z.string(),
  }),
});

/** What the club sees when it answers a request. */
export const switchReviewSchema = switchRequestSchema.extend({
  id: z.string(),
  member: z.object({ fullName: z.string(), memberNo: z.string(), birthDate: day, age: z.number() }),
});
export const switchReviewPageSchema = z.object({
  items: z.array(switchReviewSchema),
  next: z.string().nullable(),
});
export const switchReviewDetailSchema = switchReviewSchema.extend({
  /** Only files that passed the scan. The links work for a short time. */
  files: z.array(documentSchema.extend({ mimeType: z.string(), url: z.string() })),
});

export type DocumentType = (typeof documentTypes)[number];
export type DocumentFileType = (typeof documentFileTypes)[number];
export type MemberDocument = z.infer<typeof documentSchema>;
export type MembershipOverview = z.infer<typeof membershipOverviewSchema>;
export type MembershipSwitch = z.infer<typeof membershipSwitchSchema>;
export type SwitchRequest = z.infer<typeof switchRequestSchema>;
export type SwitchReview = z.infer<typeof switchReviewSchema>;
export type SwitchReviewDetail = z.infer<typeof switchReviewDetailSchema>;
export type UploadDocumentInput = z.infer<typeof uploadDocumentSchema>;
export type DocumentUpload = z.infer<typeof documentUploadSchema>;
export type RenewalOptions = z.infer<typeof renewalOptionsSchema>;
export type RenewalMethod = (typeof renewalMethods)[number];
export type CreateRenewalInput = z.infer<typeof createRenewalSchema>;
export type PayRenewalInput = z.infer<typeof payRenewalSchema>;
export type Renewal = z.infer<typeof renewalSchema>;

/** The last day of a period of `months` that starts on `startsOn`. */
export function periodEnd(startsOn: string, months: number): string {
  const [year = 0, month = 1, date = 1] = startsOn.split('-').map(Number);
  // A month without this day ends on its last day, so 31 January plus one month is 28 February.
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  const next = new Date(Date.UTC(year, month - 1 + months, Math.min(date, lastDay)));
  return addDays(next.toISOString().slice(0, 10), -1);
}

/** A new period follows the paid one. After a gap it starts today. */
export function nextPeriod(today: string, paidUntil: string | null, months: number) {
  const startsOn = paidUntil && paidUntil >= today ? addDays(paidUntil, 1) : today;
  return { startsOn, endsOn: periodEnd(startsOn, months) };
}
