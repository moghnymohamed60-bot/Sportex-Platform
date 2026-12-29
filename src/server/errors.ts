import type { ApiErrorBody, ErrorCode } from '@/shared';

const statusByCode: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  AUTH_INVALID: 401,
  PASSWORD_WRONG: 403,
  FILE_INVALID: 422,
  FORBIDDEN: 403,
  NOT_ELIGIBLE_AGE: 403,
  NOT_FOUND: 404,
  MEMBERSHIP_NOT_MATCHED: 404,
  EMAIL_NOT_ON_RECORD: 403,
  GUARDIAN_CONSENT_REQUIRED: 403,
  CODE_INVALID: 422,
  CODE_EXPIRED: 410,
  CONFLICT: 409,
  EMAIL_TAKEN: 409,
  ALREADY_IN_TEAM: 409,
  TEAM_FULL: 409,
  SLOT_TAKEN: 409,
  MEMBERSHIP_INACTIVE: 403,
  TRIP_FULL: 409,
  PASS_INVALID: 404,
  PASS_CANCELLED: 410,
  PASS_WRONG_DAY: 409,
  PASS_USED: 409,
  CARD_INVALID: 422,
  PAYMENT_FAILED: 402,
  ACCOUNT_LOCKED: 423,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export class AppError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    fields?: Record<string, string>,
  ) {
    const body: ApiErrorBody = fields ? { code, message, fields } : { code, message };
    super(body, statusByCode[code]);
  }
}
