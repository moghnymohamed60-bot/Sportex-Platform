import { expect, test } from '@playwright/test';
import { mailTo, password } from './helpers';

test('signs up with a membership number and an emailed code', async ({ page }) => {
  const email = 'nadine.mostafa@example.com';
  await page.goto('/sign-up');
  // The club is only asked for when there is more than one.
  const club = page.getByLabel('Club', { exact: true });
  if (await club.count()) await club.selectOption({ index: 1 });
  await page.getByLabel('Member ID').fill('204540');

  // A wrong birth date is refused, without saying which part is wrong.
  await page.getByLabel('Birth date').fill('1998-10-03');
  await page.getByRole('button', { name: 'Verify membership' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByLabel('Birth date').fill('1998-10-02');
  await page.getByRole('button', { name: 'Verify membership' }).click();
  await expect(page.getByRole('heading', { name: 'Complete your account' })).toBeVisible();
  await expect(page.getByText('Nadine Mostafa')).toBeVisible();

  const since = Date.now();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const code = /\b\d{6}\b/.exec(await mailTo(email, since))?.[0] ?? '';
  await page.getByRole('textbox').first().pressSequentially(code);
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await page.getByRole('link', { name: 'Go to log in' }).click();

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  await page.waitForURL('**/home');
  await expect(page.getByRole('heading', { name: /Nadine/ })).toBeVisible();
});
