import { z } from 'zod';
import files from '../../data/image-files.json';
import manifest from '../../data/image-manifest.json';

export const WIDTHS = [480, 960, 1600] as const;
export const FOLDERS = ['hero', 'facilities', 'sports', 'trips', 'news', 'equipment'] as const;

const share = z.number().min(0).max(1);

/** One entry of data/image-manifest.json: where a photo comes from and how it is cropped. */
export const manifestEntry = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  slot: z.enum(FOLDERS),
  shape: z.enum(['16:9', '4:5', '21:9', '16:10', '4:3', '1:1']),
  subject: z.string().min(1),
  /** The place named on the photo's own page. Every trip photo needs one. */
  location: z.string().optional(),
  sourcePageUrl: z.url(),
  downloadUrl: z.url(),
  photographer: z.string().min(1),
  licence: z.enum([
    'Unsplash License',
    'Pexels License',
    'Pixabay Content License',
    'CC0 1.0',
    'CC BY 4.0',
    'CC BY-SA 4.0',
  ]),
  licenceUrl: z.url(),
  checkedOn: z.iso.date(),
  originalWidth: z.int().positive(),
  originalHeight: z.int().positive(),
  focalPoint: z.strictObject({ x: share, y: share }),
  /** Part of the original to use, for example to leave out a brand name. */
  crop: z.strictObject({ left: share, top: share, width: share, height: share }).optional(),
  /** English text for the message key photos.<id>. Empty for a decorative photo. */
  altText: z.string(),
  source: z.enum(['stock', 'client-supplied']),
});
export type ManifestEntry = z.infer<typeof manifestEntry>;

/** Written by scripts/fetch-images.ts. */
export interface ImageFile {
  key: string;
  width: number;
  height: number;
  /** The focal point inside the cropped file, for object-position. */
  position: string;
  blur: string;
}

export const images = manifest as ManifestEntry[];
const byId = new Map(images.map((entry) => [entry.id, entry]));

export function findImage(id: string | null | undefined) {
  const entry = id ? byId.get(id) : undefined;
  const file = entry && (files as Record<string, ImageFile>)[entry.id];
  return entry && file ? { ...entry, file } : undefined;
}

export const imagePath = (
  entry: Pick<ManifestEntry, 'id' | 'slot'>,
  width: number,
  format: 'avif' | 'webp',
) => `/images/${entry.slot}/${entry.id}-${width}.${format}`;
