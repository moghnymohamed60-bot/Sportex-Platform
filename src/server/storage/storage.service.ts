import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { UploadTarget } from '@/shared';
import type { Config } from '../config';

export interface StoredFile {
  size: number;
  contentType: string;
}

/** Private files. Phones upload and download with short-lived signed links. */
export abstract class StorageService {
  abstract uploadTarget(key: string, contentType: string, maxBytes: number): Promise<UploadTarget>;
  /** Null when nothing was uploaded under this key. */
  abstract find(key: string): Promise<StoredFile | null>;
  abstract read(key: string): Promise<Uint8Array>;
  abstract url(key: string): Promise<string>;
  abstract remove(key: string): Promise<void>;

  /** What the app needs to show the photo of a trip, court or sport. */
  async photo(row: { photoKey: string | null; photoAlt: string | null; photoHash: string | null }) {
    return {
      photoUrl: row.photoKey && (await this.url(row.photoKey)),
      photoAlt: row.photoAlt,
      photoHash: row.photoHash,
    };
  }
}

export const UPLOAD_SECONDS = 5 * 60;
export const HOUR = 60 * 60;

type StorageConfig = Pick<
  Config,
  | 'S3_ENDPOINT'
  | 'S3_PUBLIC_ENDPOINT'
  | 'S3_REGION'
  | 'S3_BUCKET'
  | 'S3_ACCESS_KEY'
  | 'S3_SECRET_KEY'
>;

export class S3StorageService extends StorageService {
  private readonly client: S3Client;
  /** Signs links for phones, which may reach the storage at another address. */
  private readonly signer: S3Client;
  private readonly bucket: string;

  constructor(config: StorageConfig) {
    super();
    const clientFor = (endpoint?: string) =>
      new S3Client({
        region: config.S3_REGION,
        endpoint,
        forcePathStyle: endpoint !== undefined,
        credentials: { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY },
      });
    this.client = clientFor(config.S3_ENDPOINT);
    this.signer = clientFor(config.S3_PUBLIC_ENDPOINT ?? config.S3_ENDPOINT);
    this.bucket = config.S3_BUCKET;
  }

  async uploadTarget(key: string, contentType: string, maxBytes: number) {
    const { url, fields } = await createPresignedPost(this.signer, {
      Bucket: this.bucket,
      Key: key,
      Fields: { 'Content-Type': contentType },
      Conditions: [
        ['content-length-range', 1, maxBytes],
        ['eq', '$Content-Type', contentType],
      ],
      Expires: UPLOAD_SECONDS,
    });
    return { url, fields, key };
  }

  async find(key: string) {
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { size: head.ContentLength ?? 0, contentType: head.ContentType ?? '' };
    } catch (error) {
      if ((error as { name?: string }).name === 'NotFound') return null;
      throw error;
    }
  }

  async read(key: string) {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!Body) throw new Error(`The file ${key} is empty`);
    return Body.transformToByteArray();
  }

  url(key: string) {
    // Signed at the start of the hour, so the link stays the same and phones can cache the file.
    const signingDate = new Date(Math.floor(Date.now() / (HOUR * 1000)) * HOUR * 1000);
    return getSignedUrl(this.signer, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: 2 * HOUR,
      signingDate,
    });
  }

  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  /** For the demo seed. */
  async put(key: string, body: Uint8Array, contentType: string) {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }

  async createBucket() {
    try {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
    } catch (error) {
      const { name } = error as { name?: string };
      if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists') throw error;
    }
  }
}
