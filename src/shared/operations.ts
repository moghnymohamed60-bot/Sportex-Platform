import { z } from 'zod';

const instant = z.iso.datetime();
const day = z.iso.date();

export const equipmentStatuses = [
  'WAITING',
  'CONFIRMED',
  'ORDERED',
  'REJECTED',
  'CANCELLED',
] as const;
export const requestPriorities = ['NORMAL', 'URGENT'] as const;
const amount = z.number().int().min(1).max(500);

const equipmentRequestSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  item: z.string(),
  quantity: z.number(),
  neededOn: day,
  priority: z.enum(requestPriorities),
  note: z.string().nullable(),
  status: z.enum(equipmentStatuses),
  /** Why the club said no. */
  reviewNote: z.string().nullable(),
  createdAt: instant,
});
export const coachEquipmentSchema = z.object({
  now: instant,
  today: day,
  items: z.array(z.object({ id: z.string(), name: z.string(), available: z.number() })),
  requests: z.array(equipmentRequestSchema),
});
export const requestEquipmentSchema = z.object({
  itemId: z.uuid(),
  quantity: amount,
  neededOn: day,
  priority: z.enum(requestPriorities).default('NORMAL'),
  note: z.string().trim().max(300).optional(),
});

export const adminEquipmentSchema = z.object({
  now: instant,
  today: day,
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      imageId: z.string().nullable(),
      total: z.number(),
      inUse: z.number(),
      available: z.number(),
      lowLevel: z.number(),
      low: z.boolean(),
    }),
  ),
  /** Waiting ones first, then the newest. */
  requests: z.array(
    equipmentRequestSchema.extend({
      coach: z.string(),
      team: z.string().nullable(),
      available: z.number(),
      order: z
        .object({ reference: z.string(), quantity: z.number(), receivedAt: instant.nullable() })
        .nullable(),
    }),
  ),
});
export const orderEquipmentSchema = z.object({ quantity: amount });
export const rejectRequestSchema = z.object({
  reason: z.string().trim().min(5, 'Write a short reason.').max(300),
});
export const saveEquipmentSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    total: z.number().int().min(0).max(5000),
    inUse: z.number().int().min(0).max(5000),
    lowLevel: z.number().int().min(0).max(500),
  })
  .refine((value) => value.inUse <= value.total, {
    path: ['inUse'],
    message: 'More are in use than there are.',
  });

export type EquipmentStatus = (typeof equipmentStatuses)[number];
export type CoachEquipment = z.infer<typeof coachEquipmentSchema>;
export type RequestEquipmentInput = z.output<typeof requestEquipmentSchema>;
export type AdminEquipment = z.infer<typeof adminEquipmentSchema>;
export type SaveEquipmentInput = z.infer<typeof saveEquipmentSchema>;
