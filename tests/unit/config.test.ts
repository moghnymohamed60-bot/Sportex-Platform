import { expect, it } from 'vitest';
import { parseConfig } from '@/server/config';

const real = {
  NODE_ENV: 'production',
  DATABASE_URL: 'mysql://a:b@db/c',
  APP_URL: 'https://app.test',
  APP_SECRET: 'x'.repeat(40),
  SMTP_URL: 'smtp://mail',
  S3_ACCESS_KEY: 'a',
  S3_SECRET_KEY: 'b',
  CLAMAV_URL: 'tcp://scanner:3310',
  PAYMENT_PROVIDER: 'paymob',
  PAYMOB_SECRET_KEY: 'a',
  PAYMOB_PUBLIC_KEY: 'b',
  PAYMOB_HMAC_SECRET: 'c',
  PAYMOB_CARD_INTEGRATION_ID: '1',
  PAYMOB_WALLET_INTEGRATION_ID: '2',
};

it('refuses settings that are unsafe on a real server', () => {
  expect(() => parseConfig(real)).not.toThrow();
  for (const [key, value] of [
    ['DATABASE_URL', 'sqlite:x'],
    ['APP_SECRET', `dev-only-${'x'.repeat(30)}`],
    ['APP_SECRET', 'short'],
    ['APP_URL', 'http://app.test'],
    ['PAYMENT_PROVIDER', 'mock'],
    ['CLAMAV_URL', undefined],
    ['MAIL_DIR', 'mail'],
    ['STORAGE_DIR', 'files'],
    ['DEMO_NOW', '2026-12-05T09:41:00+02:00'],
  ] as const) {
    expect(() => parseConfig({ ...real, [key]: value }), key).toThrow(key);
  }
  expect(() => parseConfig({ ...real, PAYMOB_HMAC_SECRET: '' })).toThrow('PAYMENT_PROVIDER');
});

it('needs a mail server and a storage, or a folder for each', () => {
  const env = { ...real, NODE_ENV: 'development' };
  expect(() => parseConfig({ ...env, SMTP_URL: undefined })).toThrow('SMTP_URL');
  expect(() => parseConfig({ ...env, S3_SECRET_KEY: undefined })).toThrow('S3_ACCESS_KEY');
  const folders = { MAIL_DIR: 'mail', STORAGE_DIR: 'files' };
  expect(() =>
    parseConfig({ ...env, ...folders, SMTP_URL: undefined, S3_ACCESS_KEY: undefined }),
  ).not.toThrow();
});
