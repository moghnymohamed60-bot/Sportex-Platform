import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { z } from 'zod';
import { announcements, courts, sports, stories, trips } from '../../prisma/seed/data';
import { creditsMarkdown } from '../../scripts/image-credits';
import { findImage, imagePath, images, manifestEntry, WIDTHS } from '../../src/lib/images';

test('the manifest is valid and has no double ids', () => {
  z.array(manifestEntry).parse(images);
  expect(new Set(images.map((i) => i.id)).size).toBe(images.length);
});

test('every photo has all its files, each under 250 KB, and the folder is under 40 MB', () => {
  let total = 0;
  for (const image of images) {
    expect(findImage(image.id), image.id).toBeDefined();
    for (const width of WIDTHS) {
      for (const format of ['avif', 'webp'] as const) {
        const file = `public${imagePath(image, width, format)}`;
        expect(existsSync(file), file).toBe(true);
        expect(statSync(file).size, file).toBeLessThan(250 * 1024);
        total += statSync(file).size;
      }
    }
  }
  expect(total).toBeLessThan(40 * 1024 * 1024);
});

test('no photo is used for two slots, except the two shapes of the login photo', () => {
  const pages = images.filter((i) => i.id !== 'hero-login-portrait').map((i) => i.sourcePageUrl);
  expect(new Set(pages).size).toBe(pages.length);
});

test('every trip photo names its town', () => {
  for (const { image, city } of trips) {
    for (const id of [image, `${image}-2`, `${image}-3`]) {
      expect(findImage(id)?.location, id).toContain(city);
    }
  }
});

test('every photo id in the demo club is in the manifest', () => {
  const seed = readdirSync('prisma/seed')
    .map((name) => readFileSync(`prisma/seed/${name}`, 'utf8'))
    .join('\n');
  const ids = [
    ...[...seed.matchAll(/'((?:facility|equipment)-[a-z-]+)'/g)].map((m) => m[1]),
    ...courts.map((c) => c.image),
    ...sports.map((s) => `sport-${s.name.toLowerCase().replaceAll(' ', '-')}`),
    ...[...stories, ...announcements].map((n) => `news-${n.image}`),
  ];
  expect(ids.length).toBeGreaterThan(40);
  for (const id of ids) expect(findImage(id), id).toBeDefined();
});

test('IMAGE_CREDITS.md matches the manifest', () => {
  expect(readFileSync('IMAGE_CREDITS.md', 'utf8')).toBe(creditsMarkdown(images));
});
