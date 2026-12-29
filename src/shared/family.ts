import { z } from 'zod';
import { relations, sessionSchema, teamRefSchema } from './member';

const day = z.iso.date();
const memberType = z.enum(['MAIN', 'AFFILIATE']);

export const familyMemberSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  memberNo: z.string(),
  type: memberType,
  birthDate: day,
  /** Null for the member who is looking. */
  relation: z.enum(relations).nullable(),
  /** Their membership is paid and has not ended. */
  active: z.boolean(),
});
/** The member who is looking comes first. */
export const familySchema = z.object({ people: z.array(familyMemberSchema) });

/** Knowing both the number and the birth date shows that this is really family. */
export const findFamilySchema = z.object({
  /** A member ID or a 14-digit national ID. */
  number: z.string().trim().min(1).max(20),
  birthDate: day,
});
export const foundFamilySchema = z.object({
  fullName: z.string(),
  memberNo: z.string(),
  birthDate: day,
  age: z.number(),
  type: memberType,
  /** The relations that fit this person's age and gender. */
  relations: z.array(z.enum(relations)),
});
export const addFamilySchema = findFamilySchema.extend({ relation: z.enum(relations) });

export const familyRecordSchema = familyMemberSchema.extend({
  attendance: z.object({ attended: z.number(), total: z.number() }),
  teams: z.array(teamRefSchema),
  upNext: z.array(sessionSchema),
});

export type Relation = (typeof relations)[number];
export type FamilyMember = z.infer<typeof familyMemberSchema>;
export type Family = z.infer<typeof familySchema>;
export type FindFamilyInput = z.infer<typeof findFamilySchema>;
export type FoundFamily = z.infer<typeof foundFamilySchema>;
export type AddFamilyInput = z.infer<typeof addFamilySchema>;
export type FamilyRecord = z.infer<typeof familyRecordSchema>;
