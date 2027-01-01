import { expect, test, type Page } from '@playwright/test';
import { as, type Person } from './helpers';
import { checkPhotos, VIEWPORTS } from './photos';

/** Where each person starts. Every other page is found by following links. */
const starts: Record<string, { person?: Person; from: string[] }> = {
  visitor: { from: ['/login', '/sign-up', '/forgot-password', '/credits'] },
  member: { person: 'haya', from: ['/home', '/services', '/book'] },
  parent: { person: 'ahmed', from: ['/home', '/services', '/membership'] },
  affiliate: { person: 'omar', from: ['/home', '/membership', '/membership/switch'] },
  coach: { person: 'coach', from: ['/coach'] },
  doctor: { person: 'doctor', from: ['/doctor'] },
  admin: { person: 'admin', from: ['/admin', '/admin/players?tab=teams', '/admin/visitors/scan'] },
  gate: { person: 'gate', from: ['/gate'] },
};
const files = /\.ics|\/api\/|\/(xlsx|pdf)\?/;
const ID = /[0-9a-f]{8}-[0-9a-f-]{27}|\d{4}-\d{2}-\d{2}/g;

/** One page of each kind. Two bookings look the same, so one is enough. */
const kind = (link: string) => {
  const url = new URL(link, 'http://site');
  const tab = url.searchParams.get('tab');
  return url.pathname.replace(ID, '*') + (tab ? `?tab=${tab}` : '');
};

async function crawl(page: Page, from: string[], width: number) {
  const seen = new Set<string>();
  const queue = [...from];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`${page.url()}: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${page.url()}: ${message.text()}`);
  });
  for (let link = queue.shift(); link; link = queue.shift()) {
    if (seen.has(kind(link))) continue;
    seen.add(kind(link));
    await checkPhotos(page, link, width);
    await expect(page.locator('h1').first(), `${link}: heading`).toBeVisible();
    await expect(page.getByText('Page not found'), link).toHaveCount(0);
    const links = await page
      .locator('a[href^="/"]')
      .evaluateAll((all) => all.map((a) => a.getAttribute('href') ?? ''));
    queue.push(...links.filter((href) => !files.test(href) && !seen.has(kind(href))));
  }
  expect(errors).toEqual([]);
  return [...seen];
}

for (const [name, { person, from }] of Object.entries(starts)) {
  for (const width of VIEWPORTS) {
    test(`every page for the ${name} at ${width} px`, async ({ browser }) => {
      test.setTimeout(240_000);
      const page = person ? await as(browser, person) : await browser.newPage();
      const pages = await crawl(page, from, width);
      test.info().annotations.push({ type: 'pages', description: pages.join(' ') });
      console.log(`${name} ${width}: ${pages.length} pages`);
    });
  }
}
