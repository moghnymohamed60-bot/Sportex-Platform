import { createRenewalSchema, type CreateRenewalInput } from '@/shared';

type Items = CreateRenewalInput['items'];

/** Who is renewed with which plan, as it stands in the address: `member.plan,member.plan`. */
export const itemsText = (items: Items) =>
  items.map(({ memberId, planId }) => `${memberId}.${planId}`).join();
export function readItems(text: string | undefined): Items {
  const items = (text ?? '')
    .split(',')
    .map((pair) => pair.split('.'))
    .map(([memberId, planId]) => ({ memberId, planId }));
  return createRenewalSchema.shape.items.safeParse(items).data ?? [];
}
