import { expect, test } from '@playwright/test';
import { as, payByCard } from './helpers';

test('books Padel Court 1, pays, sees the payment and cancels', async ({ browser }) => {
  const page = await as(browser, 'haya');
  await page.goto('/book');
  await page.getByRole('link', { name: 'View times for Padel Court 1' }).click();
  // The last day is far enough away for the deposit to come back.
  await page.getByRole('group', { name: '1. Choose a day' }).getByRole('button').last().click();
  const slot = page.getByRole('button', { name: /Available/ }).last();
  const time = (await slot.innerText()).split('\n')[0] ?? '';
  await slot.click();
  const court = new URL(page.url()).pathname;
  await page.getByRole('link', { name: 'Review booking' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm booking' })).toBeVisible();

  // A declined card books nothing, and the court can still be paid for.
  await page.getByRole('button', { name: /^Pay EGP .* & Confirm/ }).click();
  await payByCard(page, 'Declined');
  await expect(page.getByText('Payment was not completed')).toBeVisible();
  await page.getByRole('button', { name: /^Pay EGP/ }).click();
  await payByCard(page);
  await expect(page.getByRole('heading', { name: 'Your court is booked' })).toBeVisible();

  const other = await as(browser, 'omar');
  await other.goto(court);
  await other.getByRole('group', { name: '1. Choose a day' }).getByRole('button').last().click();
  await expect(
    other.getByRole('button', { name: new RegExp(`${time.replace(/\s/g, '\\s')}.*Booked`) }),
  ).toBeDisabled();

  await page.goto('/payments');
  await expect(page.getByText(/Padel Court 1/).first()).toBeVisible();
  await page.goto('/notifications');
  await expect(page.getByText(/Padel Court 1/).first()).toBeVisible();

  await page.goto('/payments');
  await page
    .getByRole('link', { name: /Padel Court 1/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible();

  await other.reload();
  await other.getByRole('group', { name: '1. Choose a day' }).getByRole('button').last().click();
  await expect(
    other.getByRole('button', { name: new RegExp(`${time.replace(/\s/g, '\\s')}.*Available`) }),
  ).toBeEnabled();
});
