import { expect, type Page } from '@playwright/test';

export const VIEWPORTS = [390, 768, 1440];

/** Opens a route, scrolls to its end, and checks every photo on it. */
export async function checkPhotos(page: Page, route: string, width: number) {
  const outside: string[] = [];
  const onRequest = (request: { url(): string; resourceType(): string }) => {
    const url = new URL(request.url());
    if (request.resourceType() === 'image' && url.protocol.startsWith('http')) {
      if (url.host !== new URL(page.url()).host && page.url() !== 'about:blank') {
        outside.push(url.href);
      }
    }
  };
  page.on('request', onRequest);
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript(() => {
    const shifts = window as unknown as { layoutShift: number };
    shifts.layoutShift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) shifts.layoutShift += entry.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto(route);
  // Scrolling while the loading state is up would count as movement of the page.
  await page.locator('h1').first().waitFor();
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) {
      window.scrollTo(0, y);
      await new Promise((done) => setTimeout(done, 40));
    }
  });
  const label = `${route} at ${width} px`;
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const waiting = [...document.images].filter(
            (image) =>
              !image.complete &&
              // The next slides of a carousel are only fetched when they come near.
              image.getBoundingClientRect().left < window.innerWidth,
          );
          // On a busy computer the scrolling can pass a photo before the browser asks for it.
          waiting[0]?.scrollIntoView({ block: 'center' });
          return waiting.length;
        }),
      {
        message: `${label}: photos still loading`,
        // The first visitor of a page waits until its photos are resized.
        timeout: 20_000,
      },
    )
    .toBe(0);

  const problems = await page.evaluate(() =>
    [...document.images].flatMap((image) => {
      const found = [];
      if (image.complete && !image.naturalWidth) found.push(`broken: ${image.currentSrc}`);
      if (!image.hasAttribute('alt')) found.push(`no alt: ${image.currentSrc}`);
      return found;
    }),
  );
  expect(problems, label).toEqual([]);
  expect(outside, `${label}: outside image hosts`).toEqual([]);
  const size = await page.evaluate(() => ({
    shift: (window as unknown as { layoutShift: number }).layoutShift,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  expect(size.shift, `${label}: layout shift`).toBeLessThan(0.02);
  expect(size.overflow, `${label}: sideways scroll`).toBeLessThanOrEqual(0);
  page.off('request', onRequest);
}
