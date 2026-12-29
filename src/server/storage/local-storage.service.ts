import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Config } from '../config';
import { HOUR, StorageService, UPLOAD_SECONDS } from './storage.service';

type LocalConfig = Pick<Config, 'APP_URL' | 'APP_SECRET'> & { STORAGE_DIR: string };

/**
 * Files in a folder on this computer, for development without a storage server.
 * `FilesController` answers the signed links.
 */
export class LocalStorageService extends StorageService {
  constructor(private readonly config: LocalConfig) {
    super();
  }

  async uploadTarget(key: string, contentType: string, maxBytes: number) {
    const expires = String(Math.floor(Date.now() / 1000) + UPLOAD_SECONDS);
    const signature = this.sign('upload', key, contentType, String(maxBytes), expires);
    return {
      url: `${this.config.APP_URL}/api/v1/files`,
      fields: { 'Content-Type': contentType, key, maxBytes: String(maxBytes), expires, signature },
      key,
    };
  }

  /** Saves an upload when it fits the permission that `uploadTarget` signed. */
  async accept(fields: Record<string, unknown>, body: Uint8Array) {
    const [key, contentType, maxBytes, expires] = [
      String(fields.key),
      String(fields['Content-Type']),
      String(fields.maxBytes),
      String(fields.expires),
    ];
    if (!this.allows(fields.signature, expires, 'upload', key, contentType, maxBytes)) return false;
    if (body.length < 1 || body.length > Number(maxBytes)) return false;
    await this.put(key, body, contentType);
    return true;
  }

  /** The file behind a link from `url`, or null when the link is wrong or too old. */
  async open(key: string, expires: string, signature: unknown) {
    if (!this.allows(signature, expires, 'read', key)) return null;
    const file = await this.find(key);
    return file && { contentType: file.contentType, body: await this.read(key) };
  }

  async find(key: string) {
    try {
      const [{ size }, contentType] = await Promise.all([
        stat(this.file(key)),
        readFile(this.typeFile(key), 'utf8'),
      ]);
      return { size, contentType };
    } catch (error) {
      if ((error as { code?: string }).code === 'ENOENT') return null;
      throw error;
    }
  }

  async read(key: string): Promise<Uint8Array> {
    return readFile(this.file(key));
  }

  async url(key: string) {
    // The same for a whole hour, so that the app can cache the file.
    const expires = String((Math.floor(Date.now() / (HOUR * 1000)) + 2) * HOUR);
    const query = new URLSearchParams({ key, expires, signature: this.sign('read', key, expires) });
    return `${this.config.APP_URL}/api/v1/files?${query}`;
  }

  async remove(key: string) {
    await rm(this.file(key), { force: true });
    await rm(this.typeFile(key), { force: true });
  }

  async put(key: string, body: Uint8Array, contentType: string) {
    await mkdir(this.config.STORAGE_DIR, { recursive: true });
    await writeFile(this.typeFile(key), contentType);
    await writeFile(this.file(key), body);
  }

  // One flat name for each key, so a key can never point outside the folder.
  private file(key: string) {
    return path.join(this.config.STORAGE_DIR, `file-${encodeURIComponent(key)}`);
  }

  private typeFile(key: string) {
    return path.join(this.config.STORAGE_DIR, `type-${encodeURIComponent(key)}`);
  }

  private sign(...parts: string[]) {
    return createHmac('sha256', `files:${this.config.APP_SECRET}`)
      .update(JSON.stringify(parts))
      .digest('hex');
  }

  private allows(signature: unknown, expires: string, ...parts: string[]) {
    const expected = Buffer.from(this.sign(...parts, expires));
    const given = Buffer.from(String(signature));
    return (
      given.length === expected.length &&
      timingSafeEqual(given, expected) &&
      Number(expires) * 1000 > Date.now()
    );
  }
}
