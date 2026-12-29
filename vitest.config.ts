import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');

const databases = {
  mysql: process.env.TEST_MYSQL_URL,
  postgresql: process.env.TEST_POSTGRES_URL,
};
for (const [engine, url] of Object.entries(databases)) {
  if (!url) console.warn(`No ${engine} test database is set, so its tests do not run.`);
}

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      // The same tests on every engine that has a database.
      ...Object.entries(databases)
        .filter(([, url]) => url)
        .map(([name, url]) => ({
          test: {
            name,
            include: ['tests/integration/**/*.test.ts'],
            globalSetup: 'tests/integration/setup.ts',
            env: { DATABASE_URL: url as string },
            provide: { databaseUrl: url as string },
            hookTimeout: 60_000,
          },
        })),
    ],
  },
});
