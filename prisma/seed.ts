import { existsSync } from 'node:fs';
import { createPrismaClient } from '../src/server/db/client.ts';
import { seedDemo } from './seed/seed.ts';

if (existsSync('.env')) process.loadEnvFile('.env');
if (process.env.NODE_ENV === 'production')
  throw new Error('The demo seed must not run in production.');
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env');

const prisma = createPrismaClient(process.env.DATABASE_URL);
try {
  const created = await seedDemo(prisma, process.env.SEED_PASSWORD ?? 'Sportex#2026');
  console.log(created ? 'Demo club created.' : 'Demo club already exists. Nothing changed.');
} finally {
  await prisma.$disconnect();
}
