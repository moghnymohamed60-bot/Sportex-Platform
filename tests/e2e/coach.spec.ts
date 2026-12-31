import { expect, test } from '@playwright/test';
import { as, openNews } from './helpers';

// One story: the later steps need what the earlier ones wrote.
test.describe.configure({ mode: 'serial' });

test('the coach adds a session and the player sees it', async ({ browser }) => {
  const coach = await as(browser, 'coach');
  await coach.goto('/coach/plan/new');
  await coach.getByLabel('Title').fill('Court: Fast breaks');
  await coach.getByLabel('Date').fill('2026-12-12');
  await coach.getByLabel('Starts').fill('16:00');
  await coach.getByLabel('Ends').fill('17:30');
  const place = coach.getByLabel('Place', { exact: true });
  await place.selectOption({ label: 'Another place' });
  await coach.getByLabel('Name of the place').fill('Outdoor court');
  await coach.getByRole('textbox', { name: 'Drill 1' }).fill('Three-lane weave');
  await coach.getByLabel('Minutes 1', { exact: true }).fill('20');
  await coach.getByRole('button', { name: 'Publish plan & notify players' }).click();
  await expect(coach.getByText('Session added')).toBeVisible();

  const player = await as(browser, 'haya');
  await player.goto('/schedule/2026-12-12');
  await expect(player.getByText('Court: Fast breaks').first()).toBeVisible();
  await openNews(player, /Fast breaks/);
});

test('attendance, ratings and a comment reach the dashboard', async ({ browser }) => {
  const coach = await as(browser, 'coach');
  await coach.goto('/coach/attendance');
  await coach.getByRole('button', { name: 'Mark all as attended' }).click();
  await coach.getByRole('button', { name: 'Haya Tanany: Absent' }).click();
  const before = await as(browser, 'haya');
  await before.goto('/dashboard');
  const share = before.getByRole('table').filter({ hasText: 'of' }).first();
  const old = await share.innerText();
  await coach.getByRole('button', { name: 'Save attendance & notify absent players' }).click();
  await expect(coach.getByText('Attendance saved')).toBeVisible();
  await before.reload();
  await expect.poll(() => share.innerText()).not.toBe(old);

  await coach.goto('/coach/players');
  await coach
    .getByRole('link', { name: /Haya Tanany/ })
    .first()
    .click();
  await coach.getByRole('button', { name: 'Effort: 5 of 5' }).click();
  await coach.getByRole('button', { name: 'Skill: 4 of 5' }).click();
  await coach.getByRole('button', { name: 'Teamwork: 5 of 5' }).click();
  await coach.getByLabel('Comment for Haya').fill('Great passing under pressure today.');
  await coach.getByRole('button', { name: 'Save analytics' }).click();
  await expect(coach.getByText(/Analytics saved/)).toBeVisible();
  await before.reload();
  await expect(before.getByText('Great passing under pressure today.').first()).toBeVisible();
});

test('a match result moves the standings', async ({ browser }) => {
  const coach = await as(browser, 'coach');
  const player = await as(browser, 'haya');
  await player.goto('/standings');
  const row = player
    .getByRole('row')
    .filter({ hasText: /Our team|Gezira/ })
    .first();
  const old = await row.innerText();

  await coach.goto('/coach/results');
  await coach.getByRole('link', { name: 'Record result' }).first().click();
  const scores = coach.getByRole('region', { name: 'Final score' }).getByRole('textbox');
  await scores.nth(0).fill('61');
  await scores.nth(1).fill('55');
  await coach.getByRole('textbox', { name: 'Points, Haya Tanany' }).fill('70');
  await expect(coach.getByText(/The scorers have 70 points together/)).toBeVisible();
  await coach.getByRole('textbox', { name: 'Points, Haya Tanany' }).fill('21');
  await coach.getByRole('button', { name: 'Save results & update statistics' }).click();
  await coach.getByRole('dialog').getByRole('button', { name: 'Record now' }).click();
  await expect(coach.getByText('Result saved')).toBeVisible();

  await player.reload();
  await expect.poll(() => row.innerText()).not.toBe(old);
  await openNews(player, /Ahly/);
});

test('an injury goes to the doctor, and only the clearance comes back', async ({ browser }) => {
  test.setTimeout(150_000);
  const coach = await as(browser, 'coach');
  await coach.goto('/coach/injury');
  await coach
    .getByLabel('Injured player')
    .selectOption({ label: 'Haya Tanany #10 • Basketball U16' });
  await coach.getByText('Ankle', { exact: true }).click();
  await coach.getByText('Left', { exact: true }).click();
  await coach.getByRole('button', { name: '6', exact: true }).click();
  await coach.getByLabel('What happened?').fill('Landed on another foot after a rebound.');
  const stop = coach.getByRole('switch', { name: /Stop training/ });
  if ((await stop.getAttribute('aria-checked')) === 'false') await stop.click();
  await coach.getByRole('button', { name: 'Notify doctor' }).click();
  await expect(coach.getByText('Sent to the doctor')).toBeVisible();

  const doctor = await as(browser, 'doctor');
  await doctor.goto('/doctor/inbox');
  await doctor
    .getByRole('link', { name: /Haya Tanany/ })
    .first()
    .click();
  await doctor.getByRole('button', { name: 'Start diagnosis' }).click();
  await doctor.waitForURL('**/doctor/cases/*');
  await doctor
    .getByRole('textbox', { name: 'Diagnosis', exact: true })
    .fill('Torn ligament QX7, grade 1');
  await doctor.getByRole('button', { name: 'Save diagnosis' }).click();
  await expect(doctor.getByText('Diagnosis saved.')).toBeVisible();
  await doctor
    .getByRole('textbox', { name: 'What happened, in simple words' })
    .fill('You stretched a band in your ankle.');
  await doctor.getByLabel('Expected return to training').fill('2026-12-20');
  await doctor.getByRole('textbox', { name: 'Step 1' }).fill('Rest and protect');
  await doctor.getByRole('textbox', { name: 'Task 1' }).fill('Ice the ankle');
  await doctor.getByRole('textbox', { name: 'What the player can do' }).fill('Walk on flat ground');
  await doctor.getByRole('textbox', { name: 'What to avoid' }).fill('Running and jumping');
  await doctor.getByRole('textbox', { name: 'Contact the doctor if' }).fill('The swelling grows');
  await doctor.getByRole('button', { name: 'Send to the player' }).click();
  await expect(doctor.getByText('Plan sent. The player has been told.')).toBeVisible();
  const medicalCase = doctor.url();

  const player = await as(browser, 'haya');
  await openNews(player, /recovery/i);
  await player.goto('/recovery');
  await expect(player.getByText('Torn ligament QX7, grade 1').first()).toBeVisible();
  await player.getByRole('checkbox', { name: /Ice the ankle/ }).click();
  await player.getByRole('button', { name: 'I’ve read and understood' }).click();
  await expect(player.getByText(/^Confirmed /).first()).toBeVisible();
  await doctor.goto(medicalCase);
  await expect(doctor.getByText('Read and confirmed')).toBeVisible();

  await coach.goto('/coach/players');
  await coach
    .getByRole('link', { name: /Haya Tanany/ })
    .first()
    .click();
  // The list shows the holds of other players, so the player's own page must be open.
  await coach.waitForURL('**/coach/players/*');
  await expect(coach.getByText('Medical hold').first()).toBeVisible();
  await expect(coach.getByText(/QX7/)).toHaveCount(0);
  expect(await coach.content()).not.toContain('QX7');
  await expect(coach.getByRole('link', { name: 'Report an injury' })).toHaveCount(0);

  await doctor.getByRole('button', { name: 'Clear to train' }).click();
  await doctor.getByRole('dialog').getByRole('button', { name: 'Clear to train' }).click();
  await expect(
    doctor.getByText('Cleared to train. The player and the coach have been told.'),
  ).toBeVisible();
  await coach.reload();
  await expect(coach.getByText('Cleared').first()).toBeVisible();
  await openNews(coach, /Haya/, '/coach/notifications');
});
