import type { TestProject } from 'vitest/node';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { create, drop, migrate } from '../../scripts/db.ts';
import { createPrismaClient } from '../../src/server/db/client.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** A fresh database with the demo club for each run. `drop` refuses names without _test. */
export default async function setup(project: TestProject) {
  const url = project.getProvidedContext().databaseUrl;
  await drop(url);
  await create(url);
  await migrate(url);
  const prisma = createPrismaClient(url);
  await seedDemo(prisma, 'Sportex#2026').finally(() => prisma.$disconnect());
  return () => drop(url);
}
