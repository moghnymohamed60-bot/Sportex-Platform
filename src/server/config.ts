import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.string().regex(/^(mysql|postgres(ql)?):\/\//, 'Use mysql:// or postgresql://'),
    APP_URL: z
      .url()
      .default('http://localhost:3100')
      .transform((url) => url.replace(/\/$/, '')),
    /** Demo only. The club's calendar starts at this moment and runs on. */
    DEMO_NOW: z.iso.datetime({ offset: true }).optional(),
    /** Lets a production build show the demo club, for speed tests and presentations. */
    ALLOW_DEMO: z.stringbool().default(false),
  })
  .refine((env) => env.NODE_ENV !== 'production' || !env.DEMO_NOW || env.ALLOW_DEMO, {
    path: ['DEMO_NOW'],
    message: 'Must not be set in production. For a demo, also set ALLOW_DEMO=true',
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
