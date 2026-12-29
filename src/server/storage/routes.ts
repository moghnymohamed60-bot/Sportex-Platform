import { z } from 'zod';
import { maxDocumentBytes, maxPhotoBytes } from '@/shared';
import { AppError } from '../errors';
import { forEveryone, MINUTE } from '../http/route';
import { LocalStorageService } from './local-storage.service';

const maxBytes = Math.max(maxPhotoBytes, maxDocumentBytes);

/** Stands in for the storage server. It answers only while files are kept in STORAGE_DIR. */
export const fileRoutes = [
  forEveryone.post('/files', { limit: [60, MINUTE] }, async ({ s, request }) => {
    // Refused before it is read into memory. The form adds a little to the file.
    const size = Number(request.headers.get('content-length'));
    if (!size || size > maxBytes + 10_000) throw refused();
    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!(s.storage instanceof LocalStorageService) || !form || !(file instanceof Blob)) {
      throw refused();
    }
    const fields = Object.fromEntries([...form].filter(([name]) => name !== 'file'));
    if (!(await s.storage.accept(fields, new Uint8Array(await file.arrayBuffer())))) {
      throw refused();
    }
  }),
  forEveryone.get(
    '/files',
    { query: z.object({ key: z.string(), expires: z.string(), signature: z.string() }) },
    async ({ s, query }) => {
      const file =
        s.storage instanceof LocalStorageService
          ? await s.storage.open(query.key, query.expires, query.signature)
          : null;
      if (!file) throw new AppError('FORBIDDEN', 'This link does not work any more.');
      return new Response(Buffer.from(file.body), {
        headers: {
          'Content-Type': file.contentType,
          'Cache-Control': 'private, max-age=3600',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'X-Content-Type-Options': 'nosniff',
        },
      });
    },
  ),
];

const refused = () => new AppError('FILE_INVALID', 'The upload was refused.');
