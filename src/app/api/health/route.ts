import { prismaClient } from '@/server/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await prismaClient().$queryRaw`SELECT 1`;
    return Response.json({ status: 'ok' });
  } catch (error) {
    console.error('Health check failed', error);
    return Response.json({ status: 'error', code: 'DATABASE_UNAVAILABLE' }, { status: 503 });
  }
}
