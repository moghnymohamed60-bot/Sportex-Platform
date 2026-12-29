import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');

const databases = {
  mysql: process.env.TEST_MYSQL_URL,
  postgresql: process.env.TEST_POSTGRES_URL,
};
for (const [engine, url] of Object.entries(databases)) {
  if (!url) console.warn(`No ${engine} test database is set, so its tests do not run.`);
}

const alias = { '@': path.resolve('src') };

export default defineConfig({
  test: {
    // Seeding and long workflows are slow on a computer with little memory.
    maxWorkers: 4,
    projects: [
      { resolve: { alias }, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      // The same tests on every engine that has a database.
      ...Object.entries(databases)
        .filter(([, url]) => url)
        .map(([name, url]) => ({
          resolve: { alias },
          test: {
            name,
            include: ['tests/integration/**/*.test.ts'],
            globalSetup: 'tests/integration/setup.ts',
            setupFiles: 'tests/integration/database-per-file.ts',
            testTimeout: 30_000,
            env: { DATABASE_URL: url as string },
            provide: { databaseUrl: url as string },
            hookTimeout: 60_000,
          },
        })),
    ],
  },
});
