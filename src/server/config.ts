import { z } from 'zod';
import type { PaymobConfig } from './payments/paymob.provider';

const url = () => z.url().transform((value) => value.replace(/\/$/, ''));
const DEV_SECRET_PREFIX = 'dev-only';

interface PaymobEnv {
  PAYMOB_SECRET_KEY?: string;
  PAYMOB_PUBLIC_KEY?: string;
  PAYMOB_HMAC_SECRET?: string;
  PAYMOB_CARD_INTEGRATION_ID?: number;
  PAYMOB_WALLET_INTEGRATION_ID?: number;
}

/** `null` when any part is missing. */
export function paymobConfig(env: PaymobEnv): PaymobConfig | null {
  const secretKey = env.PAYMOB_SECRET_KEY;
  const publicKey = env.PAYMOB_PUBLIC_KEY;
  const hmacSecret = env.PAYMOB_HMAC_SECRET;
  const cardIntegrationId = env.PAYMOB_CARD_INTEGRATION_ID;
  const walletIntegrationId = env.PAYMOB_WALLET_INTEGRATION_ID;
  if (!secretKey || !publicKey || !hmacSecret || !cardIntegrationId || !walletIntegrationId) {
    return null;
  }
  return { secretKey, publicKey, hmacSecret, cardIntegrationId, walletIntegrationId };
}

const base = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().regex(/^(mysql|postgres(ql)?):\/\//, 'Use mysql:// or postgresql://'),
  /** The address people open. Links in emails and payment pages start with it. */
  APP_URL: url().default('http://localhost:3100'),
  /** Signs codes, file links and visitor passes. */
  APP_SECRET: z.string().min(32),
  /** Demo only. The club's calendar starts at this moment and runs on. */
  DEMO_NOW: z.iso.datetime({ offset: true }).optional(),
  /** Lets a production build show the demo club, for speed tests and presentations. */
  ALLOW_DEMO: z.stringbool().default(false),
  /** How many proxies stand in front of the site. Rate limits need the caller's real address. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  /** Development only. Emails become text files in this folder instead of being sent. */
  MAIL_DIR: z.string().optional(),
  MAIL_FROM: z.string().default('Sportex <no-reply@sportex.local>'),
  /** Development only. Uploaded files stay in this folder, and no S3 storage is needed. */
  STORAGE_DIR: z.string().optional(),
  S3_ENDPOINT: z.url().optional(),
  /** The address browsers use for the same storage, when it differs from S3_ENDPOINT. */
  S3_PUBLIC_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('sportex'),
  S3_ACCESS_KEY: z.string().default(''),
  S3_SECRET_KEY: z.string().default(''),
  /** The virus scanner for uploaded papers, such as tcp://127.0.0.1:3310. */
  CLAMAV_URL: z.url({ protocol: /^tcp$/ }).optional(),
  /** `mock` shows a demo payment page and moves no money. */
  PAYMENT_PROVIDER: z.enum(['mock', 'paymob']).default('mock'),
  PAYMOB_SECRET_KEY: z.string().optional(),
  PAYMOB_PUBLIC_KEY: z.string().optional(),
  PAYMOB_HMAC_SECRET: z.string().optional(),
  PAYMOB_CARD_INTEGRATION_ID: z.coerce.number().int().optional(),
  PAYMOB_WALLET_INTEGRATION_ID: z.coerce.number().int().optional(),
});

const schema = base.superRefine((env, context) => {
  const need = (ok: unknown, key: keyof typeof env, message: string) => {
    if (!ok) context.addIssue({ code: 'custom', path: [key], message });
  };
  need(env.SMTP_URL || env.MAIL_DIR, 'SMTP_URL', 'Set a mail server, or MAIL_DIR in development');
  need(
    env.STORAGE_DIR || (env.S3_ACCESS_KEY && env.S3_SECRET_KEY),
    'S3_ACCESS_KEY',
    'Set the S3 keys, or STORAGE_DIR in development',
  );
  need(
    env.PAYMENT_PROVIDER !== 'paymob' || paymobConfig(env),
    'PAYMENT_PROVIDER',
    'Paymob needs its keys and both integration ids',
  );
  if (env.NODE_ENV !== 'production' || env.ALLOW_DEMO) return;
  need(!env.DEMO_NOW, 'DEMO_NOW', 'Must not be set for a real club. For a demo, set ALLOW_DEMO');
  need(
    !env.APP_SECRET.startsWith(DEV_SECRET_PREFIX),
    'APP_SECRET',
    'The development secret must not be used in production',
  );
  need(env.APP_URL.startsWith('https:'), 'APP_URL', 'Must use HTTPS in production');
  need(!env.MAIL_DIR, 'MAIL_DIR', 'Must not be set in production');
  need(!env.STORAGE_DIR, 'STORAGE_DIR', 'Must not be set in production');
  need(env.CLAMAV_URL, 'CLAMAV_URL', 'Uploads must be scanned in production');
  need(
    env.PAYMENT_PROVIDER !== 'mock',
    'PAYMENT_PROVIDER',
    'The demo provider confirms bookings without money',
  );
});

export type Config = z.infer<typeof schema>;

export function parseConfig(env: Record<string, string | undefined>): Config {
  const result = schema.safeParse(env);
  if (!result.success) throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}

let cached: Config | undefined;
/** Read on first use, so that a build does not need a database. */
export const config = () => (cached ??= parseConfig(process.env));
