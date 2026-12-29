import type { Config } from '../config';
import { LocalStorageService } from './local-storage.service';
import { S3StorageService } from './storage.service';

export function createStorage(config: Config) {
  const { STORAGE_DIR } = config;
  return STORAGE_DIR
    ? new LocalStorageService({ ...config, STORAGE_DIR })
    : new S3StorageService(config);
}
