import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { mailTo, password, people } from './helpers';

// An address of its own, so that these logins do not use up the limit of other tests.
test.use({ extraHTTPHeaders: { 'x-forwarded-for': '10.20.30.40' } });
const email = people.zeina;
const changed = 'A-New-Pass#2027';

async function login(page: Page, word: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(word);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
}

test('a locked account is opened again by a new password', async ({ page }) => {
  await page.goto('/login');
  for (let attempt = 1; attempt <= 5; attempt++) {
    const answer = page.waitForResponse('**/auth/login');
    await login(page, 'not-the-password');
    await answer;
  }
  // Even the right password is refused now.
  await login(page, password);
  await expect(page.getByText(/Too many failed attempts/)).toBeVisible();

  const since = Date.now();
  await page.goto('/forgot-password');
  await page.getByRole('textbox').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const link = /https?:\S*\/reset-password\S*/.exec(await mailTo(email, since))?.[0] ?? '';
  const { pathname, search } = new URL(link);
  await page.goto(pathname + search);
  const fields = page.locator('input[autocomplete="new-password"]');
  await fields.nth(0).fill(changed);
  await fields.nth(1).fill(changed);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('Password changed')).toBeVisible();

  // The link works once.
  await page.goto(pathname + search);
  await page.locator('input[autocomplete="new-password"]').nth(0).fill(password);
  await page.locator('input[autocomplete="new-password"]').nth(1).fill(password);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('This link has expired')).toBeVisible();

  await page.goto('/login');
  await login(page, changed);
  await page.waitForURL('**/home');

  await test.step('changes a setting', async () => {
    await page.goto('/settings');
    const news = page.getByRole('switch', { name: 'Club news' });
    const before = await news.getAttribute('aria-checked');
    const saved = page.waitForResponse((answer) => answer.request().method() !== 'GET');
    await news.click();
    expect((await saved).ok()).toBe(true);
    await page.reload();
    await expect(news).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  });

  await test.step('adds and removes a photo', async () => {
    await page.goto('/profile/photo');
    const picture = { width: 900, height: 700, channels: 3 as const, background: '#8899aa' };
    await page.locator('input[type=file]').setInputFiles({
      name: 'me.jpg',
      mimeType: 'image/jpeg',
      buffer: await sharp({ create: picture }).jpeg().toBuffer(),
    });
    await expect(page.getByText('Your photo was changed')).toBeVisible();
    await page.getByRole('button', { name: 'Remove photo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove photo' }).click();
    await expect(page.getByText('Your photo was removed')).toBeVisible();
  });

  await test.step('downloads their data', async () => {
    await page.goto('/my-data');
    await page.getByLabel('Enter your password to confirm').fill('wrong');
    await page.getByRole('button', { name: 'Download my data' }).click();
    await expect(page.getByText('That password is not right. Please try again.')).toBeVisible();
    await page.getByLabel('Enter your password to confirm').fill(changed);
    const file = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download my data' }).click();
    const text = await readFile(await (await file).path(), 'utf8');
    expect(text).toContain('Zeina Mahmoud');
    expect(text).toContain('Recovery plans');
    expect(text).not.toMatch(/argon2|passwordHash|myData\./);
  });
});

test('a password never gets into the address', async ({ browser }) => {
  // What happens when somebody is faster than the scripts of the page.
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Member Login' })).toBeVisible();
  expect(page.url()).not.toContain('password');
});
