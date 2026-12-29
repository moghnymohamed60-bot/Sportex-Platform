import { test } from '@playwright/test';
import { checkPhotos, VIEWPORTS } from './photos';

for (const width of VIEWPORTS) {
  test(`photos on /credits at ${width} px`, async ({ page }) => {
    await checkPhotos(page, '/credits', width);
  });
}
