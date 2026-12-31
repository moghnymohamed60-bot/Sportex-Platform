import { expect, type Browser, type Page } from '@playwright/test';

export const people = {
  haya: 'haya.tanany@example.com',
  zeina: 'zeina.mahmoud@example.com',
  ahmed: 'ahmed.tanany@example.com',
  omar: 'omar.khalil@example.com',
  coach: 'ahmed.samir@coach.gezira.club',
  doctor: 'nour.hassan@doctor.gezira.club',
  admin: 'admin@gezira.club',
  gate: 'gate@gezira.club',
};
export type Person = keyof typeof people;
export const password = process.env.SEED_PASSWORD ?? 'Sportex#2026';

/** A browser of its own for one person, already logged in. */
export async function as(browser: Browser, person: Person): Promise<Page> {
  const context = await browser.newContext();
  const answer = await context.request.post('/api/v1/auth/login', {
    data: { email: people[person], password },
  });
  expect(answer.ok()).toBe(true);
  return context.newPage();
}

/** Fills the page of the demo payment provider. */
export async function payByCard(page: Page, card: 'Approved' | 'Declined' = 'Approved') {
  await page.waitForURL(/demo-payment/);
  await page.getByRole('button', { name: `Use this card: ${card}` }).click();
  await page.getByRole('button', { name: /^Pay EGP/ }).click();
}
