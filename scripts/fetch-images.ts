/**
 * Downloads every photo in data/image-manifest.json and writes the files the site serves:
 * AVIF and WebP at three widths, plus size and blur data in data/image-files.json.
 * Unchanged photos are skipped. A file named public/images/_custom/<id>.jpg (or .png, .webp)
 * replaces the stock photo with that id.
 */
import { createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { FOLDERS, type ImageFile, imagePath, manifestEntry, WIDTHS } from '../src/lib/images.ts';
import { creditsMarkdown } from './image-credits.ts';

const MAX_FILE = 250 * 1024;
const MAX_FOLDER = 40 * 1024 * 1024;
const PUBLIC = 'public';
const CUSTOM = path.join(PUBLIC, 'images', '_custom');
const MANIFEST = 'data/image-manifest.json';
const FILES = 'data/image-files.json';

const entries = z.array(manifestEntry).parse(JSON.parse(await readFile(MANIFEST, 'utf8')));
const previous: Record<string, ImageFile> = existsSync(FILES)
  ? JSON.parse(await readFile(FILES, 'utf8'))
  : {};
const custom = new Map(
  (existsSync(CUSTOM) ? await readdir(CUSTOM) : [])
    .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
    .map((name) => [path.parse(name).name, path.join(CUSTOM, name)]),
);
for (const id of custom.keys()) {
  if (!entries.some((entry) => entry.id === id)) console.warn(`No photo slot is called ${id}.`);
}

async function original(entry: z.infer<typeof manifestEntry>) {
  const own = custom.get(entry.id);
  if (own) return readFile(own);
  // Unsplash resizes on request. A cropped photo needs more pixels to start with.
  const url = new URL(entry.downloadUrl);
  if (url.hostname === 'images.unsplash.com') {
    url.search = `?w=${entry.crop ? 4500 : 2600}&q=88&fm=jpg`;
  }
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`${response.status} from ${url.hostname}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
}

const outputs = (entry: z.infer<typeof manifestEntry>) =>
  WIDTHS.flatMap((width) =>
    (['avif', 'webp'] as const).map((format) => ({
      width,
      format,
      file: path.join(PUBLIC, imagePath(entry, width, format)),
    })),
  );

async function build(entry: z.infer<typeof manifestEntry>): Promise<ImageFile> {
  const own = custom.get(entry.id);
  entry.source = own ? 'client-supplied' : 'stock';
  const key = createHash('sha256')
    .update(JSON.stringify([entry.downloadUrl, entry.shape, entry.focalPoint, entry.crop ?? null]))
    .update(own ? await readFile(own) : '')
    .digest('hex')
    .slice(0, 16);
  const before = previous[entry.id];
  if (before?.key === key && outputs(entry).every(({ file }) => existsSync(file))) return before;

  const source = await original(entry);
  const { autoOrient } = await sharp(source).metadata();
  const { width: fullWidth, height: fullHeight } = autoOrient;

  // The part of the original that may be used, then the largest slot shape inside it.
  const area = own ? undefined : entry.crop;
  const left = Math.round((area?.left ?? 0) * fullWidth);
  const top = Math.round((area?.top ?? 0) * fullHeight);
  const areaWidth = Math.min(Math.round((area?.width ?? 1) * fullWidth), fullWidth - left);
  const areaHeight = Math.min(Math.round((area?.height ?? 1) * fullHeight), fullHeight - top);
  const [w = 1, h = 1] = entry.shape.split(':').map(Number);
  const width = Math.min(areaWidth, Math.floor((areaHeight * w) / h));
  const height = Math.min(areaHeight, Math.floor((width * h) / w));
  const { x, y } = own ? { x: 0.5, y: 0.5 } : entry.focalPoint;
  const place = (focal: number, total: number, size: number) =>
    Math.round(Math.min(Math.max(focal * total - size / 2, 0), total - size));
  const dx = place(x, areaWidth, width);
  const dy = place(y, areaHeight, height);
  const percent = (focal: number, total: number, offset: number, size: number) =>
    `${Math.round(Math.min(Math.max((focal * total - offset) / size, 0), 1) * 100)}%`;

  // Decoded once at the largest size. Every file is made from these pixels.
  const largest = Math.max(...WIDTHS);
  const { data: pixels, info } = await sharp(source)
    .autoOrient()
    .extract({ left: left + dx, top: top + dy, width, height })
    .resize(largest)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const picture = () => sharp(pixels, { raw: info });
  if (width < 1600) console.warn(`${entry.id} is only ${width} px wide after cropping.`);

  await mkdir(path.join(PUBLIC, 'images', entry.slot), { recursive: true });
  for (const output of outputs(entry)) {
    for (let quality = output.format === 'avif' ? 50 : 74; ; quality -= 8) {
      if (quality < 20) throw new Error(`${output.file} cannot be made smaller than 250 KB.`);
      const image = picture().resize(output.width);
      const data = await (
        output.format === 'avif'
          ? image.avif({ quality, effort: 2 })
          : image.webp({ quality, effort: 6 })
      ).toBuffer();
      if (data.length >= MAX_FILE) continue;
      await writeFile(output.file, data);
      break;
    }
  }
  const blur = await picture().resize(16).webp({ quality: 40 }).toBuffer();
  console.log(`${entry.id} done`);
  return {
    key,
    width: info.width,
    height: info.height,
    position: `${percent(x, areaWidth, dx, width)} ${percent(y, areaHeight, dy, height)}`,
    blur: `data:image/webp;base64,${blur.toString('base64')}`,
  };
}

const files: Record<string, ImageFile> = {};
/** Saved after every photo, so that a stopped run can go on where it was. */
const save = () => {
  const known = { ...previous, ...files };
  const sorted = entries.flatMap(({ id }) => (known[id] ? [[id, known[id]]] : []));
  writeFileSync(FILES, JSON.stringify(Object.fromEntries(sorted), null, 2) + '\n');
};
const failed: string[] = [];
const queue = [...entries];
sharp.concurrency(2);
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      try {
        files[entry.id] = await build(entry);
        save();
      } catch (error) {
        failed.push(`${entry.id}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }),
);

await writeFile(MANIFEST, JSON.stringify(entries, null, 2) + '\n');
await writeFile('IMAGE_CREDITS.md', creditsMarkdown(entries));

// Remove files this script made for photos that are no longer in the manifest.
const wanted = new Set(entries.flatMap((e) => outputs(e).map((o) => path.normalize(o.file))));
let total = 0;
for (const folder of FOLDERS) {
  const dir = path.join(PUBLIC, 'images', folder);
  for (const name of existsSync(dir) ? await readdir(dir) : []) {
    const file = path.join(dir, name);
    if (!wanted.has(file) && /-(480|960|1600)\.(avif|webp)$/.test(name)) await rm(file);
    else total += (await stat(file)).size;
  }
}
console.log(`${Object.keys(files).length} photos, ${(total / 1024 / 1024).toFixed(1)} MB`);
if (total > MAX_FOLDER) failed.push('public/images is larger than 40 MB.');
if (failed.length) {
  console.error(failed.join('\n'));
  process.exitCode = 1;
}
