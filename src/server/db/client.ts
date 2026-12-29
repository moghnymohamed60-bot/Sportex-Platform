import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/mysql/client.ts';
import { PrismaClient as PostgresClient } from '../../generated/postgresql/client.ts';
import { engineOf } from './engine.ts';

/**
 * Both clients come from the same schema, so they have the same models and enums.
 * The app is typed against the MySQL one.
 */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  if (engineOf(databaseUrl) === 'postgresql') {
    const adapter = new PrismaPg({ connectionString: databaseUrl, max: 10 });
    return new PostgresClient({ adapter }) as unknown as PrismaClient;
  }
  const url = new URL(databaseUrl);
  return new PrismaClient({
    adapter: new PrismaMariaDb({
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.slice(1),
      connectionLimit: 10,
      // MySQL 8 sends its public key for the first password exchange on a non-TLS connection.
      allowPublicKeyRetrieval: true,
    }),
  });
}
