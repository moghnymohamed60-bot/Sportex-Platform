import type { TestProject } from 'vitest/node';
import { create, drop, dropCopies, migrate } from '../../scripts/db.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** A new, empty database for each run. Every test file copies it (see database-per-file.ts). */
export default async function setup(project: TestProject) {
  const url = project.getProvidedContext().databaseUrl;
  const clean = async () => {
    await dropCopies(url);
    await drop(url);
  };
  await clean();
  await create(url);
  await migrate(url);
  return clean;
}
