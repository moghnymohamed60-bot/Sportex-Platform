import { z } from 'zod';
import { emailSchema, newPasswordSchema } from './auth';

/** Membership numbers repeat across clubs, so the club is part of the identity. */
export const membershipSchema = z.object({
  clubId: z.uuid(),
  membershipNo: z.string().trim().min(1).max(20),
  birthDate: z.iso.date(),
});
export const startSignupSchema = membershipSchema.extend({ email: emailSchema });
export const signupCodeSchema = z.string().regex(/^\d{6}$/);
export const completeSignupSchema = z.object({
  signupId: z.uuid(),
  code: signupCodeSchema,
  password: newPasswordSchema,
});

export const clubListSchema = z.array(z.object({ id: z.string(), name: z.string() }));
export const signupMemberSchema = z.object({
  fullName: z.string(),
  membershipNo: z.string(),
  birthDate: z.string(),
  age: z.number(),
  type: z.enum(['MAIN', 'AFFILIATE']),
});
export const signupStartedSchema = z.object({ signupId: z.string() });

export type MembershipInput = z.infer<typeof membershipSchema>;
export type StartSignupInput = z.infer<typeof startSignupSchema>;
export type CompleteSignupInput = z.infer<typeof completeSignupSchema>;
export type SignupMember = z.infer<typeof signupMemberSchema>;
