import { expect, test } from '@playwright/test';
import { as, openNews } from './helpers';

test('a parent adds a child and registers them in Football U12', async ({ browser }) => {
  const parent = await as(browser, 'ahmed');
  await parent.goto('/family/add');
  await parent.getByLabel('Member ID').fill('204519');
  await parent.getByLabel('Birth date').fill('2015-08-22');
  await parent.getByRole('button', { name: 'Verify' }).click();
  await expect(parent.getByText('Youssef Tanany')).toBeVisible();
  await parent.getByText('Son', { exact: true }).click();
  await parent.getByRole('button', { name: 'Add to my family' }).click();
  await parent.waitForURL('**/family');
  await expect(parent.getByText('Youssef Tanany').first()).toBeVisible();

  await parent.goto('/register');
  await parent
    .getByRole('link', { name: /Football/ })
    .first()
    .click();
  await parent
    .getByRole('link', { name: /Under 12/ })
    .first()
    .click();
  await parent.getByText('Youssef Tanany').first().click();
  const send = parent.getByRole('button', { name: 'Send registration request' });
  await expect(send).toBeDisabled();
  await parent.getByRole('checkbox', { name: /I am the parent or guardian/ }).check();
  await send.click();
  await expect(parent.getByRole('heading', { name: 'Registration request sent' })).toBeVisible();
  const status = new URL(parent.url()).pathname;

  const admin = await as(browser, 'admin');
  await admin.goto('/admin/players');
  await admin.getByRole('button', { name: /^Approve Youssef Tanany/ }).click();
  await expect(admin.getByText('Approved. The member has been told.')).toBeVisible();

  await parent.goto(status);
  await expect(
    parent.getByRole('heading', { name: 'The registration is confirmed' }),
  ).toBeVisible();
  await openNews(parent, /Football|Youssef/);
});

test('a full team takes nobody else', async ({ browser }) => {
  const page = await as(browser, 'haya');
  await page.goto('/register');
  await page
    .getByRole('link', { name: /Basketball/ })
    .first()
    .click();
  await page
    .getByRole('link', { name: /Under 18/ })
    .first()
    .click();
  await expect(page.getByText('This team is full.', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Team full' })).toBeDisabled();
});
