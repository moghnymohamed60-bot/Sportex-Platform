import { expect } from 'vitest';
import type { z } from 'zod';
import { parseConfig } from '@/server/config';
import { createPrismaClient } from '@/server/db/client';
import type { Email } from '@/server/email/email.service';
import { createDispatcher } from '@/server/http/dispatch';
import type { Route } from '@/server/http/route';
import { routes } from '@/server/routes';
import { createServices, type Services } from '@/server/services';
import { type StoredFile, StorageService } from '@/server/storage/storage.service';

export const testEnv = {
  NODE_ENV: 'test',
  APP_SECRET: 'test-secret-that-is-long-enough-to-pass',
  SMTP_URL: 'smtp://localhost:1',
  APP_URL: 'https://app.test',
  // Lets a test choose its address with X-Forwarded-For, so rate limits do not mix.
  TRUST_PROXY: '1',
  S3_ACCESS_KEY: 'test',
  S3_SECRET_KEY: 'test',
};

/** Keeps files in memory. The real storages have their own test. */
export class FakeStorage extends StorageService {
  readonly files = new Map<string, StoredFile>();
  /** The content, for tests in which it matters. */
  readonly contents = new Map<string, Uint8Array>();

  async uploadTarget(key: string, contentType: string) {
    return { url: 'https://files.test', fields: { 'Content-Type': contentType }, key };
  }
  async find(key: string) {
    return this.files.get(key) ?? null;
  }
  async read(key: string) {
    return this.contents.get(key) ?? new Uint8Array();
  }
  async url(key: string) {
    return `https://files.test/${key}`;
  }
  async remove(key: string) {
    this.files.delete(key);
  }
}

type Class<T> = abstract new (...args: never[]) => T;

export interface TestApp {
  handle(request: Request): Promise<Response>;
  services: Services;
  get<T>(type: Class<T>): T;
  close(): Promise<void>;
}

/** The real services and routes on the test database. Emails are collected instead of sent. */
export function startApp(env: Record<string, string> = {}, extra: Route[] = []) {
  const config = parseConfig({ ...testEnv, ...env, DATABASE_URL: process.env.DATABASE_URL });
  const emails: Email[] = [];
  const files = new FakeStorage();
  const prisma = createPrismaClient(config.DATABASE_URL);
  const services = createServices(config, prisma, {
    email: { send: async (email: Email) => void emails.push(email) },
    storage: env.STORAGE_DIR ? undefined : files,
  });
  const parts: unknown[] = [...Object.values(services), services.payments.provider];
  const app: TestApp = {
    handle: createDispatcher(services, [...routes, ...extra]),
    services,
    get: <T>(type: Class<T>) => {
      const found = parts.find((part) => part instanceof type);
      if (!found) throw new Error(`There is no ${type.name}`);
      return found as T;
    },
    close: () => prisma.$disconnect(),
  };
  return { app, emails, files };
}

interface Reply {
  status: number;
  // The tests read answers freely. The shared schemas check their shape where it matters.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  text: string;
  headers: Headers;
  /** The login cookie, when this answer sets one. */
  cookie: string;
}

class Call implements PromiseLike<Reply> {
  private readonly headers = new Headers();
  private readonly url: URL;
  private payload?: BodyInit;
  private wanted?: number;
  private wantedBody?: unknown;

  constructor(
    private readonly app: TestApp,
    private readonly method: string,
    path: string,
  ) {
    this.url = new URL(path, testEnv.APP_URL);
  }
  set(name: string, value: string) {
    this.headers.set(name, value);
    return this;
  }
  query(values: Record<string, unknown>) {
    for (const [name, value] of Object.entries(values)) {
      this.url.searchParams.set(name, String(value));
    }
    return this;
  }
  send(body?: object) {
    if (body) this.payload = body instanceof FormData ? body : JSON.stringify(body);
    return this;
  }
  expect(status: number, body?: unknown) {
    this.wanted = status;
    this.wantedBody = body;
    return this;
  }
  then<A = Reply, B = never>(
    done?: ((value: Reply) => A | PromiseLike<A>) | null,
    failed?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(done, failed);
  }

  private async run(): Promise<Reply> {
    const request = new Request(this.url, {
      method: this.method,
      headers: this.headers,
      body: this.payload,
    });
    const response = await this.app.handle(request);
    const text = await response.text();
    const json = response.headers.get('content-type')?.includes('json');
    const body = json ? JSON.parse(text) : {};
    if (this.wanted) {
      expect(response.status, `${this.method} ${this.url.pathname} answered ${text}`).toBe(
        this.wanted,
      );
    }
    if (this.wantedBody !== undefined) expect(body).toEqual(this.wantedBody);
    const cookie = response.headers.get('set-cookie')?.split(';')[0] ?? '';
    return { status: response.status, body, text, headers: response.headers, cookie };
  }
}

export const request = (app: TestApp) => ({
  get: (path: string) => new Call(app, 'GET', path),
  post: (path: string) => new Call(app, 'POST', path),
  put: (path: string) => new Call(app, 'PUT', path),
  patch: (path: string) => new Call(app, 'PATCH', path),
  delete: (path: string) => new Call(app, 'DELETE', path),
});

export type Caller = Awaited<ReturnType<typeof loginAs>>;
let lastIp = 0;
/** A person with a session. Each has an address of their own, so rate limits do not mix. */
export async function loginAs(app: TestApp, email: string, password: string) {
  const ip = `10.8.0.${++lastIp}`;
  const { cookie } = await request(app)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email, password })
    .expect(200);
  const send = (method: 'get' | 'post' | 'put' | 'patch' | 'delete') => (path: string) =>
    request(app)[method](`/api/v1/${path}`).set('X-Forwarded-For', ip).set('Cookie', cookie);
  return {
    cookie,
    get: send('get'),
    post: send('post'),
    put: send('put'),
    patch: send('patch'),
    delete: send('delete'),
    read: async <T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> =>
      schema.parse((await send('get')(path).expect(200)).body),
  };
}
