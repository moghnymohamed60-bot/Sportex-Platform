import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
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

/** The text of the newest email to an address, sent after a moment. */
export async function mailTo(address: string, since: number): Promise<string> {
  const folder = path.resolve(process.env.MAIL_DIR ?? '.local/mail');
  let file: string | undefined;
  await expect
    .poll(async () => {
      const all = await readdir(folder).catch(() => []);
      file = all
        .filter((name) => name.includes(address))
        .sort()
        .at(-1);
      // The name starts with the time, written as 2026-12-31T18-40-00-000Z.
      const sent = file?.slice(0, 24).replace(/T(\d\d)-(\d\d)-(\d\d)-/, 'T$1:$2:$3.') ?? '';
      return Date.parse(sent) >= since;
    })
    .toBe(true);
  return readFile(path.join(folder, file ?? ''), 'utf8');
}

/** The action left a notification for this person. */
export async function openNews(page: Page, words: RegExp, route = '/notifications') {
  await page.goto(route);
  await expect(page.getByRole('main').getByText(words).first()).toBeVisible();
}
