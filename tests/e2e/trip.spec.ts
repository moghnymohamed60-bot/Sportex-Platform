import { expect, test } from '@playwright/test';
import { as, openNews, payByCard } from './helpers';

test('books two seats on a trip and pays for them', async ({ browser }) => {
  const page = await as(browser, 'haya');
  await page.goto('/trips');
  await page
    .getByRole('link', { name: /Ain Sokhna Beach Day/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Book this trip' }).click();
  await page.getByLabel('Member ID').fill('999999');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('No member of this club has this ID.')).toBeVisible();
  await page.getByLabel('Member ID').fill('204530');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('Omar Khalil')).toBeVisible();
  for (const box of await page.getByRole('checkbox').all()) {
    const row = page.getByRole('listitem').filter({ has: box });
    await box.setChecked(/\(You\)|Omar Khalil/.test(await row.innerText()));
  }
  await expect(page.getByText(/^2 x EGP/)).toBeVisible();
  await page.getByRole('button', { name: /^Confirm booking - EGP/ }).click();
  await payByCard(page);
  await expect(page.getByRole('heading', { name: 'You’re all set' })).toBeVisible();
  await expect(page.getByText(/Omar Khalil • ID 204530/)).toBeVisible();
  await openNews(page, /Ain Sokhna/);
  await page.goto('/payments');
  await expect(page.getByText(/Ain Sokhna/).first()).toBeVisible();
});
