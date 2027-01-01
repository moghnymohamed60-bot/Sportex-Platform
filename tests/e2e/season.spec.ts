import { expect, test } from '@playwright/test';
import { as } from './helpers';

test('the office draws a training into the week of a team', async ({ browser }) => {
  const page = await as(browser, 'admin');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/admin/sessions/season');
  await page.getByRole('link', { name: /^U18/ }).first().click();
  await expect(page).toHaveURL(/team=/);
  const sunday = page.locator('[data-day="0"]');
  await sunday.scrollIntoViewIfNeeded();
  const before = await page.locator('[data-own]').count();
  const box = await sunday.boundingBox();
  if (!box) throw new Error('The week calendar is not shown.');
  // Early in the morning, when no other team trains.
  await page.mouse.move(box.x + 40, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 75, { steps: 5 });
  await page.mouse.up();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('What they train').fill('Passing');
  await dialog.getByLabel('Venue').selectOption({ index: 1 });
  await dialog.getByRole('button', { name: 'Add to the week' }).click();
  await expect(page.locator('[data-own]')).toHaveCount(before + 1);
});
