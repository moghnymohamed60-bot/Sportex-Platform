import { z, type ZodType } from 'zod';
import type { ApiErrorBody } from '@/shared';
import { cookieName, readCookie, sessionCookie } from '../auth/cookie';
import type { OpenedSession } from '../auth/session.service';
import { AppError } from '../errors';
import { createLogger } from '../logger';
import type { Services } from '../services';
import { RateLimit } from './rate-limit';
import { type Context, HOUR, MINUTE, type Route } from './route';

const MAX_JSON = 100 * 1024;
const PREFIX = '/api/v1';
const DEFAULT_LIMIT = [300, MINUTE] as const;
/** Stops guessing one member's birth date from many addresses. */
const MEMBER_LIMIT = [10, HOUR] as const;

/** Gives the same answer for every unknown path, method or role problem. */
export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message;
  throw new AppError('VALIDATION_FAILED', 'Check the highlighted fields.', fields);
}

export function createDispatcher(services: Services, routes: Route[]) {
  const logger = createLogger('Api');
  const limits = new RateLimit();
  const { config } = services;
  const table = routes.map((route) => ({ route, parts: route.path.split('/').slice(1) }));

  function find(method: string, pathname: string) {
    const given = pathname.slice(PREFIX.length + 1).split('/');
    // A fixed word wins over a name, so /payments/summary is not a payment called "summary".
    const matches = table
      .filter(
        ({ route, parts }) =>
          route.method === method &&
          parts.length === given.length &&
          parts.every((part, i) => part.startsWith(':') || part === given[i]),
      )
      .sort((a, b) => variables(a.parts) - variables(b.parts));
    const [match] = matches;
    if (!match) throw new AppError('NOT_FOUND', 'There is nothing here.');
    const params: Record<string, string> = {};
    match.parts.forEach((part, i) => {
      if (part.startsWith(':')) params[part.slice(1)] = decode(given[i] ?? '');
    });
    return { route: match.route, params };
  }

  async function handle(request: Request, setSession: Context['setSession']): Promise<Response> {
    const url = new URL(request.url);
    const { route, params } = find(request.method, url.pathname);
    if (request.method !== 'GET' && !route.crossSite) checkOrigin(request, config.APP_URL);

    const device = {
      ip: clientIp(request, config.TRUST_PROXY),
      userAgent: request.headers.get('user-agent') ?? '',
    };
    let actor = null;
    if (route.access !== 'public') {
      const token = readCookie(request.headers.get('cookie'), cookieName(config.APP_URL));
      actor = await services.sessions.actor(token);
      if (!actor) throw new AppError('UNAUTHENTICATED', 'Please log in again.');
      if (!route.access.includes(actor.role)) {
        throw new AppError('FORBIDDEN', 'You do not have access to this.');
      }
    }
    const caller = actor?.userId ?? device.ip;
    if (
      !limits.allow(`all ${caller}`, DEFAULT_LIMIT) ||
      (route.limit && !limits.allow(`${route.method} ${route.path} ${caller}`, route.limit))
    ) {
      throw tooMany();
    }

    const input = route.body ? await readJson(request) : undefined;
    const member = memberNumber(input);
    if (member && !limits.allow(`member ${member}`, MEMBER_LIMIT)) throw tooMany();

    const context: Context = {
      s: services,
      actor,
      params,
      body: route.body && parse(route.body, input),
      query: route.query && parse(route.query, Object.fromEntries(url.searchParams)),
      key: route.idempotent ? parse(z.uuid(), request.headers.get('idempotency-key')) : '',
      request,
      device,
      setSession,
    };
    const result = await route.run(context as Context<never, never, never, never>);
    if (result instanceof Response) return result;
    if (result === undefined) return new Response(null, { status: route.status ?? 204 });
    return Response.json(result, { status: route.status ?? (route.method === 'POST' ? 201 : 200) });
  }

  return async (request: Request): Promise<Response> => {
    let cookie: string | undefined;
    const setSession = (session: OpenedSession | null) => {
      cookie = sessionCookie(config.APP_URL, session);
    };
    const response = await handle(request, setSession).catch((error: unknown) => {
      if (error instanceof AppError) return Response.json(error.body(), { status: error.status });
      logger.error(
        `${request.method} ${new URL(request.url).pathname} failed`,
        error instanceof Error ? error.stack : String(error),
      );
      const body: ApiErrorBody = {
        code: 'INTERNAL',
        message: 'Something went wrong. Please try again.',
      };
      return Response.json(body, { status: 500 });
    });
    if (cookie) response.headers.append('Set-Cookie', cookie);
    // Answers belong to one person, so nothing on the way may keep them.
    if (!response.headers.has('Cache-Control')) {
      response.headers.set('Cache-Control', 'private, no-store');
    }
    return response;
  };
}

const variables = (parts: string[]) => parts.filter((part) => part.startsWith(':')).length;

function decode(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    throw new AppError('NOT_FOUND', 'There is nothing here.');
  }
}

const tooMany = () =>
  new AppError('RATE_LIMITED', 'Too many requests. Please wait a moment and try again.');

/** Another site can make a browser send a form here with the login cookie. This refuses it. */
function checkOrigin(request: Request, appUrl: string) {
  const origin = request.headers.get('origin');
  if (!origin || origin === new URL(appUrl).origin) return;
  // The site may also be opened by another name, such as 127.0.0.1 during development.
  if (URL.canParse(origin) && new URL(origin).host === request.headers.get('host')) return;
  throw new AppError('FORBIDDEN', 'This request came from another site.');
}

/** Each proxy adds the address it saw at the end, so only those last entries can be trusted. */
function clientIp(request: Request, proxies: number): string {
  const chain = request.headers.get('x-forwarded-for')?.split(',') ?? [];
  return chain.at(-Math.max(proxies, 1))?.trim() || 'unknown';
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_JSON) throw new AppError('VALIDATION_FAILED', 'The request is too large.');
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError('VALIDATION_FAILED', 'The request is not valid JSON.');
  }
}

function memberNumber(input: unknown): string | undefined {
  if (typeof input !== 'object' || input === null) return;
  const { membershipNo, number, clubId } = input as Record<string, unknown>;
  // `number` is what the family and passenger searches call it, for people who are logged in.
  const value = membershipNo ?? number;
  return value ? `${clubId ?? 'own'}:${String(value).trim()}` : undefined;
}
