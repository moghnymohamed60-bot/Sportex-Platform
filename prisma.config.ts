import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';
import { engineOf } from './src/server/db/engine.ts';

// Prisma 7 does not read .env. Values already in the environment win.
if (existsSync('.env')) process.loadEnvFile('.env');

// Not required here: `prisma generate` must work without a database.
const url = process.env.DATABASE_URL ?? '';
const engine = url ? engineOf(url) : 'mysql';

export default defineConfig({
  schema: engine === 'mysql' ? 'prisma/schema.prisma' : 'prisma/postgresql/schema.prisma',
  migrations: { path: `prisma/migrations/${engine}` },
  datasource: { url, shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL },
});
