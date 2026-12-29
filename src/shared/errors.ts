import { z } from 'zod';

/** Every error the API can return. The Figma error screens map to the named business codes. */
export const errorCodes = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'INTERNAL',
  'AUTH_INVALID',
  'PASSWORD_WRONG',
  'FILE_INVALID',
  'ACCOUNT_LOCKED',
  'EMAIL_TAKEN',
  'MEMBERSHIP_NOT_MATCHED',
  'EMAIL_NOT_ON_RECORD',
  'GUARDIAN_CONSENT_REQUIRED',
  'CODE_INVALID',
  'CODE_EXPIRED',
  'ALREADY_IN_TEAM',
  'TEAM_FULL',
  'CARD_INVALID',
  'PAYMENT_FAILED',
  'SLOT_TAKEN',
  'NOT_ELIGIBLE_AGE',
  'MEMBERSHIP_INACTIVE',
  'TRIP_FULL',
  'PASS_INVALID',
  'PASS_CANCELLED',
  'PASS_WRONG_DAY',
  'PASS_USED',
] as const;

export const apiErrorSchema = z.object({
  code: z.enum(errorCodes),
  message: z.string(),
  /** Field path to message, for form errors. */
  fields: z.record(z.string(), z.string()).optional(),
});

export type ErrorCode = (typeof errorCodes)[number];
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
