import { spawn } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { createConnection } from 'mariadb';
import { Client } from 'pg';
import { engineOf, type Engine } from '../src/server/db/engine.ts';

const ENGINES: Engine[] = ['mysql', 'postgresql'];
const schemaOf = { mysql: 'prisma/schema.prisma', postgresql: 'prisma/postgresql/schema.prisma' };

function run(args: string[], env: Record<string, string> = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { env: { ...process.env, ...env } });
    let out = '';
    let log = '';
    child.stdout.on('data', (chunk) => ((out += chunk), (log += chunk)));
    child.stderr.on('data', (chunk) => (log += chunk));
    child.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${args.join(' ')} failed:\n${log}`)),
    );
  });
}
const prisma = (args: string[], env?: Record<string, string>) =>
  run(['node_modules/prisma/build/index.js', ...args], env);

/** The PostgreSQL schema is the main schema with another provider and output folder. */
function writePostgresSchema() {
  const source = readFileSync(schemaOf.mysql, 'utf8');
  mkdirSync('prisma/postgresql', { recursive: true });
  writeFileSync(
    schemaOf.postgresql,
    source
      .replace('provider = "mysql"', 'provider = "postgresql"')
      .replace('"../src/generated/mysql"', '"../../src/generated/postgresql"'),
  );
}

async function generate() {
  writePostgresSchema();
  await Promise.all(ENGINES.map((engine) => prisma(['generate', '--schema', schemaOf[engine]])));
}

function nameOf(url: string) {
  const name = new URL(url).pathname.slice(1);
  if (!/^\w+$/.test(name)) throw new Error(`Unexpected database name: ${name}`);
  return name;
}

/** Runs one statement on the server, outside the app's own database. */
async function onServer(
  url: string,
  work: (query: (sql: string) => Promise<unknown>) => Promise<void>,
) {
  const admin = new URL(url);
  if (engineOf(url) === 'mysql') {
    const db = await createConnection({
      host: admin.hostname,
      port: Number(admin.port || 3306),
      user: decodeURIComponent(admin.username),
      password: decodeURIComponent(admin.password),
      allowPublicKeyRetrieval: true,
    });
    await work((sql) => db.query(sql)).finally(() => db.end());
  } else {
    admin.pathname = '/postgres';
    const db = new Client({ connectionString: admin.href });
    await db.connect();
    await work(async (sql) => (await db.query(sql)).rows).finally(() => db.end());
  }
}

export async function create(url: string) {
  const name = nameOf(url);
  await onServer(url, async (query) => {
    if (engineOf(url) === 'mysql') {
      await query(
        `CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
      );
    } else {
      const found = (await query(
        `SELECT 1 FROM pg_database WHERE datname = '${name}'`,
      )) as unknown[];
      if (!found.length) await query(`CREATE DATABASE "${name}"`);
    }
  });
}

export async function drop(url: string) {
  const name = nameOf(url);
  // This deletes everything in the database, so it only ever touches throwaway ones.
  if (!/_(test|shadow)$/.test(name)) throw new Error(`Refusing to drop ${name}`);
  await onServer(url, async (query) => {
    await query(
      engineOf(url) === 'mysql'
        ? `DROP DATABASE IF EXISTS \`${name}\``
        : `DROP DATABASE IF EXISTS "${name}"`,
    );
  });
}

/** Tests: a copy of a migrated, empty database. Its name keeps the _test ending. */
export async function copy(url: string, id: string): Promise<string> {
  const source = nameOf(url);
  const target = new URL(url);
  target.pathname = `/${source}_${id}_test`;
  const name = nameOf(target.href);
  if (engineOf(url) === 'postgresql') {
    await onServer(url, async (query) => {
      await query(`CREATE DATABASE "${name}" TEMPLATE "${source}"`);
    });
    return target.href;
  }
  await create(target.href);
  await onServer(url, async (query) => {
    const tables = (await query(
      `SELECT table_name AS name FROM information_schema.tables WHERE table_schema = '${source}'`,
    )) as { name: string }[];
    const statements: string[] = [];
    for (const table of tables) {
      const rows = await query(`SHOW CREATE TABLE \`${source}\`.\`${table.name}\``);
      statements.push((rows as { 'Create Table': string }[])[0]?.['Create Table'] ?? '');
    }
    await query(`USE \`${name}\``);
    // The tables point at each other, so there is no order in which every one can be created.
    await query('SET FOREIGN_KEY_CHECKS = 0');
    for (const statement of statements) await query(statement);
  });
  return target.href;
}

/** Tests: removes the copies of this test database, also those of a run that was stopped. */
export async function dropCopies(url: string) {
  const source = nameOf(url);
  if (!source.endsWith('_test')) throw new Error(`Refusing to drop copies of ${source}`);
  const mysql = engineOf(url) === 'mysql';
  const mine = new RegExp(`^${source}_\\d+_\\d+_test$`);
  await onServer(url, async (query) => {
    const all = (await query(
      mysql
        ? 'SELECT schema_name AS name FROM information_schema.schemata'
        : 'SELECT datname AS name FROM pg_database',
    )) as { name: string }[];
    for (const { name } of all.filter((database) => mine.test(database.name))) {
      await query(mysql ? `DROP DATABASE \`${name}\`` : `DROP DATABASE "${name}" WITH (FORCE)`);
    }
  });
}

export async function migrate(url: string) {
  if (engineOf(url) === 'postgresql') writePostgresSchema();
  await prisma(['migrate', 'deploy'], { DATABASE_URL: url });
}

/** Writes the SQL that takes the existing migrations to the current schema. */
async function diff(engine: Engine, name: string) {
  const dir = `prisma/migrations/${engine}`;
  const hasMigrations = existsSync(dir) && readdirSync(dir).some((entry) => /^\d/.test(entry));
  const args = ['migrate', 'diff', '--to-schema', schemaOf[engine], '--script'];
  let sql: string;
  if (hasMigrations) {
    const base = process.env[engine === 'mysql' ? 'TEST_MYSQL_URL' : 'TEST_POSTGRES_URL'];
    if (!base) throw new Error(`Set the ${engine} test database in .env to write its migration`);
    const shadow = base.replace(/_test$/, '_shadow');
    await drop(shadow);
    await create(shadow);
    sql = await prisma([...args, '--from-migrations', dir], {
      DATABASE_URL: base,
      SHADOW_DATABASE_URL: shadow,
    }).finally(() => drop(shadow));
  } else {
    sql = await prisma([...args, '--from-empty']);
  }
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  mkdirSync(`${dir}/${stamp}_${name}`, { recursive: true });
  writeFileSync(`${dir}/${stamp}_${name}/migration.sql`, sql);
  writeFileSync(`${dir}/migration_lock.toml`, `provider = "${engine}"\n`);
}

async function main(command: string, name = 'change') {
  if (!existsSync('.env') && command === 'setup') copyFileSync('.env.example', '.env');
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = () => {
    if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env');
    return process.env.DATABASE_URL;
  };
  if (command === 'generate') await generate();
  else if (command === 'create') await create(url());
  else if (command === 'migrate') await migrate(url());
  else if (command === 'diff') {
    writePostgresSchema();
    for (const engine of ENGINES) await diff(engine, name);
  } else if (command === 'setup') {
    await Promise.all([generate(), create(url())]);
    await migrate(url());
    console.log((await run(['--import', 'tsx', 'prisma/seed.ts'])).trim());
    console.log(`Ready on ${engineOf(url())}. Run: pnpm dev`);
  } else throw new Error(`Unknown command: ${command}`);
}

if (process.argv[1]?.endsWith('db.ts')) {
  main(process.argv[2] ?? '', process.argv[3]).catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
