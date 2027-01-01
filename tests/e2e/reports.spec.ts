import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { as } from './helpers';

/** The bytes of the file that a link gives. */
async function fileOf(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name }).click(),
  ]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test('the office reads the revenue of a quarter and takes it out as Excel and PDF', async ({
  browser,
}) => {
  const page = await as(browser, 'admin');
  await page.goto('/admin/reports');
  await page.getByRole('link', { name: 'Finance', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Finance report' })).toBeVisible();
  await page.getByRole('link', { name: 'Quarterly' }).click();
  await expect(page.getByText(/^Q4 2026 is still running/)).toBeVisible();
  await page.getByRole('link', { name: 'Earlier: Q3 2026' }).click();
  await expect(page.getByText('Compared with 1 Apr 2026 – 30 Jun 2026.')).toBeVisible();
  const statement = page.getByRole('region', { name: 'Revenue statement' });
  for (const line of ['Courts and gym', 'Sports academies', 'Memberships', 'Total revenue'])
    await expect(statement.getByRole('cell', { name: line, exact: true })).toBeVisible();

  const excel = await fileOf(page, 'Download: Excel');
  expect(excel.name).toBe('finance-2026-Q3.xlsx');
  expect(excel.bytes.subarray(0, 2).toString()).toBe('PK');
  const pdf = await fileOf(page, 'Download: PDF');
  expect(pdf.name).toBe('finance-2026-Q3.pdf');
  expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');
});

test('the office reports what happened in a year, with the parts it wants', async ({ browser }) => {
  const page = await as(browser, 'admin');
  await page.goto('/admin/reports');
  await page.getByRole('link', { name: 'Annual' }).click();
  await page.getByLabel('Choose a period').selectOption('2025');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(page).toHaveURL(/by=year&at=2025/);
  const trips = page.getByRole('region', { name: 'Trips' });
  await expect(trips.getByRole('cell', { name: 'Siwa Oasis Weekend' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Trips' }).uncheck();
  await expect(trips).toBeHidden();
  const file = await fileOf(page, 'Download: Excel');
  expect(file.name).toBe('club-activity-2025.xlsx');
  await page.getByRole('button', { name: 'Save report' }).click();
  await expect(page.getByText('Report saved.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Club report/ }).first()).toBeVisible();
});

test('a member cannot take the finance report', async ({ browser }) => {
  const page = await as(browser, 'haya');
  const answer = await page.request.get('/admin/reports/finance/pdf', { maxRedirects: 0 });
  expect(answer.status()).toBe(307);
});
