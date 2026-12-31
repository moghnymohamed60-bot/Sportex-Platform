import { expect, test, type Page } from '@playwright/test';
import { as, openNews } from './helpers';

async function invite(member: Page, name: string, dayFromToday: number) {
  await member.goto('/visitors/new');
  await member.getByLabel('Full name (English)').fill(name);
  await member.getByLabel('Date of birth').fill('1990-05-17');
  const days = member.getByRole('group', { name: '2. Choose the visit date' });
  await days.getByRole('button').nth(dayFromToday).click();
  await member.getByRole('button', { name: 'Send request to club admin' }).click();
  await expect(member.getByText('Waiting for club admin').first()).toBeVisible();
  return new URL(member.url()).pathname;
}
async function approve(admin: Page, name: string) {
  await admin.goto('/admin/visitors');
  await admin.getByRole('button', { name: `Approve ${name}` }).click();
  await expect(admin.getByText('Date approved.', { exact: false })).toBeVisible();
}
async function codeOf(member: Page, visit: string) {
  await member.goto(`${visit}/pass`);
  await expect(member.getByRole('img', { name: 'QR code of the visitor pass' })).toBeVisible();
  const text = await member.getByText(/^Code /).innerText();
  return text.replace('Code ', '').trim();
}
async function check(gate: Page, code: string) {
  await gate.goto('/gate');
  await gate.getByLabel('Code on the pass').fill(code);
  await gate.getByRole('button', { name: 'Check the code' }).click();
}

test('a visitor pass works once, on its own day, until it is cancelled', async ({ browser }) => {
  test.setTimeout(120_000);
  const [member, admin, gate] = [
    await as(browser, 'haya'),
    await as(browser, 'admin'),
    await as(browser, 'gate'),
  ];
  const visit = await invite(member, 'Laila Fouad', 0);
  await approve(admin, 'Laila Fouad');
  await openNews(member, /Laila Fouad/);
  const code = await codeOf(member, visit);

  // The visitor opens the shared link without an account.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/visitor-pass/${code}`);
  await expect(visitor.getByText('Laila Fouad').first()).toBeVisible();

  await check(gate, code);
  await expect(gate.getByText('Valid for today')).toBeVisible();
  await gate.getByRole('button', { name: 'Allow entry' }).click();
  await expect(gate.getByText('Entry allowed')).toBeVisible();
  await check(gate, code);
  await expect(gate.getByText('Pass not valid')).toBeVisible();
  await member.goto(visit);
  await expect(member.getByText('Visit completed').first()).toBeVisible();

  const tomorrow = await invite(member, 'Karim Adel', 1);
  await approve(admin, 'Karim Adel');
  await check(gate, await codeOf(member, tomorrow));
  await expect(gate.getByText('Pass not valid')).toBeVisible();

  const cancelled = await invite(member, 'Dina Wael', 0);
  await approve(admin, 'Dina Wael');
  const old = await codeOf(member, cancelled);
  await member.goto(cancelled);
  await member.getByRole('button', { name: 'Cancel invitation' }).click();
  await member.getByRole('dialog').getByRole('button', { name: 'Cancel invitation' }).click();
  await expect(member.getByText('Your invitation request was cancelled').first()).toBeVisible();
  await check(gate, old);
  await expect(gate.getByText('Pass not valid')).toBeVisible();
});
