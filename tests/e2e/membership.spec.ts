import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { as, openNews, payByCard } from './helpers';

test('an affiliate over 21 becomes a main member', async ({ browser }) => {
  test.setTimeout(120_000);
  const member = await as(browser, 'omar');
  const admin = await as(browser, 'admin');
  await member.goto('/membership/switch');
  const paper = await sharp({
    create: { width: 600, height: 400, channels: 3, background: 'white' },
  })
    .jpeg()
    .toBuffer();
  const inputs = member.locator('input[type=file]');
  await expect(inputs).toHaveCount(8);
  const submit = member.getByRole('button', { name: 'Submit request' });
  for (let i = 0; i < 8; i++) {
    await expect(submit).toBeDisabled();
    await inputs.nth(i).setInputFiles({
      name: `paper-${i + 1}.jpg`,
      mimeType: 'image/jpeg',
      buffer: paper,
    });
    await expect(member.getByText(`${i + 1} of 8`).first()).toBeVisible();
  }
  await member.getByRole('checkbox', { name: /I confirm these documents/ }).check();
  await submit.click();
  await expect(member.getByRole('heading', { name: 'Request submitted' })).toBeVisible();
  await expect(member.getByText('8 of 8 attached')).toBeVisible();

  await admin.goto('/admin/memberships?tab=switches');
  await admin.getByRole('link', { name: 'Review: Omar Khalil' }).click();
  const approve = admin.getByRole('button', { name: 'Approve and switch to main' });
  await expect(approve).toBeDisabled();
  await expect
    .poll(() =>
      admin
        .getByRole('img', { name: 'ID front', exact: true })
        .first()
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  for (const box of await admin.getByRole('checkbox').all()) await box.check();
  await approve.click();
  await admin
    .getByRole('dialog')
    .getByRole('button', { name: 'Approve and switch to main' })
    .click();
  await expect(admin.getByText('Omar Khalil is now a main member.')).toBeVisible();

  await member.goto('/membership/switch');
  await expect(member.getByText('You are a main member')).toBeVisible();
  await openNews(member, /main member/i);
});

test('under 21 the switch form stays closed', async ({ browser }) => {
  const page = await as(browser, 'haya');
  await page.goto('/membership/switch');
  await expect(page.getByText('Available from age 21').first()).toBeVisible();
  await expect(page.locator('input[type=file]')).toHaveCount(0);
});

test('a parent renews for the family and the end date moves', async ({ browser }) => {
  const page = await as(browser, 'ahmed');
  await page.goto('/membership/renew');
  const row = page.getByRole('listitem').filter({ hasText: 'Mona Adel' });
  await row.getByRole('checkbox').check();
  const period = await row.getByText(/^New period:/).innerText();
  const until = period.split('–').at(-1)?.trim() ?? '';
  await page.getByRole('link', { name: 'Review renewal' }).click();
  await page.getByRole('button', { name: /^Pay EGP .* & Renew/ }).click();
  await payByCard(page);
  await expect(page.getByRole('heading', { name: /1 membership renewed/ })).toBeVisible();
  await page.goto('/membership/renew');
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Mona Adel' }).getByText(`Renewed until ${until}`),
  ).toBeVisible();
  await page.goto('/payments');
  await expect(page.getByText(/renewal/i).first()).toBeVisible();
});

test('a renewal can be paid at the desk', async ({ browser }) => {
  const member = await as(browser, 'ahmed');
  await member.goto('/membership/renew');
  await member
    .getByRole('listitem')
    .filter({ hasText: 'Salma Tanany' })
    .getByRole('checkbox')
    .check();
  await member.getByRole('link', { name: 'Review renewal' }).click();
  await member.getByText('Pay at the club', { exact: true }).click();
  await member.getByRole('button', { name: 'Renew and pay at the club' }).click();
  await expect(member.getByRole('heading', { name: 'Pay at the club' })).toBeVisible();

  const admin = await as(browser, 'admin');
  await admin.goto('/admin/memberships');
  await admin.getByRole('button', { name: 'Payment received from Ahmed Tanany' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Payment received' }).click();
  await expect(admin.getByText('Renewed. Ahmed Tanany has been told.')).toBeVisible();
  await member.goto('/membership/renew');
  await expect(
    member
      .getByRole('listitem')
      .filter({ hasText: 'Salma Tanany' })
      .getByText(/Renewed until/),
  ).toBeVisible();
});
