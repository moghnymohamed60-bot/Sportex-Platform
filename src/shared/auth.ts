import { z } from 'zod';

export const roles = ['MEMBER', 'COACH', 'DOCTOR', 'ADMIN', 'GATE'] as const;
export type Role = (typeof roles)[number];

/** The rules on the sign-up screen, in the order they are shown. */
export const passwordRules = {
  length: (value: string) => value.length >= 8,
  letterCase: (value: string) => /\p{Lu}/u.test(value) && /\p{Ll}/u.test(value),
  number: (value: string) => /\p{N}/u.test(value),
  symbol: (value: string) => /[^\p{L}\p{N}\s]/u.test(value),
} as const;

/** The upper limit keeps password hashing cheap to defend. */
export const newPasswordSchema = z
  .string()
  .max(128)
  .refine((value) => Object.values(passwordRules).every((rule) => rule(value)), {
    message: 'Use at least 8 characters with upper and lowercase letters, a number and a symbol.',
  });

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(191));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export const refreshSchema = z.object({ refreshToken: z.string().min(1).max(200) });
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({
  token: z.string().min(1).max(200),
  password: newPasswordSchema,
});

export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: z.enum(roles),
  fullName: z.string(),
  club: z.object({ id: z.string(), name: z.string(), timezone: z.string() }),
  /** Main or Affiliate for a member, null for staff. */
  memberType: z.enum(['MAIN', 'AFFILIATE']).nullable(),
  /** Null for a member. */
  staffNo: z.string().nullable(),
  /** The first team a coach runs, shown on the login screen. */
  teamName: z.string().nullable(),
});
export const tokensSchema = z.object({ accessToken: z.string(), refreshToken: z.string() });
export const loginResponseSchema = tokensSchema.extend({ user: sessionUserSchema });
/** With two-step verification on, the password only leads to a code sent by email. */
export const loginResultSchema = z.union([
  loginResponseSchema,
  z.object({ loginId: z.string(), email: z.string() }),
]);
export const loginCodeSchema = z.object({
  loginId: z.uuid(),
  code: z.string().regex(/^\d{6}$/),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type SessionUser = z.infer<typeof sessionUserSchema>;
export type Tokens = z.infer<typeof tokensSchema>;
export type LoginResult = z.infer<typeof loginResultSchema>;
export type LoginCodeInput = z.infer<typeof loginCodeSchema>;
export type LoginResponse = z.infer<typeof loginResponseSchema>;
