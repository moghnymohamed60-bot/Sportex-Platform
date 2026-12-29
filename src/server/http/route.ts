import type { ZodType } from 'zod';
import { type Role, roles } from '@/shared';
import type { Actor } from '../auth/actor';
import type { Device, OpenedSession } from '../auth/session.service';
import type { Services } from '../services';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** The names after a colon: `/courts/:id/times` gives `{ id: string }`. */
type Params<Path extends string> = Path extends `${string}:${infer Name}/${infer Rest}`
  ? { [key in Name]: string } & Params<`/${Rest}`>
  : Path extends `${string}:${infer Name}`
    ? { [key in Name]: string }
    : unknown;

interface Options<Body, Query> {
  body?: ZodType<Body>;
  query?: ZodType<Query>;
  /** At most `count` calls in `ms` for each person, or for each address before login. */
  limit?: [count: number, ms: number];
  /** For a successful answer with content. Without content it is always 204. */
  status?: number;
  /** Needs an Idempotency-Key header, so a lost answer can be asked for again. */
  idempotent?: boolean;
  /** Called by other servers. The handler checks a signature itself. */
  crossSite?: boolean;
}

export interface Context<Body = unknown, Query = unknown, Who = unknown, Path = unknown> {
  s: Services;
  actor: Who;
  params: Path;
  body: Body;
  query: Query;
  /** The Idempotency-Key header. Empty when the route does not ask for one. */
  key: string;
  request: Request;
  device: Device;
  /** Changes the login cookie. `null` removes it. */
  setSession(session: OpenedSession | null): void;
}

export interface Route extends Options<unknown, unknown> {
  method: Method;
  path: string;
  access: 'public' | readonly Role[];
  run(context: Context<never, never, never, never>): unknown;
}

function routesFor<Who>(access: Route['access']) {
  const add =
    (method: Method) =>
    <Path extends string, Body = undefined, Query = undefined>(
      path: Path,
      options: Options<Body, Query>,
      run: (context: Context<Body, Query, Who, Params<Path>>) => unknown,
    ): Route => ({ ...options, method, path, access, run });
  return {
    get: add('GET'),
    post: add('POST'),
    put: add('PUT'),
    patch: add('PATCH'),
    delete: add('DELETE'),
  };
}

/** Every route names who may call it, so none is open by accident. */
export const forEveryone = routesFor<null>('public');
export const forAnyRole = routesFor<Actor>(roles);
export const forRoles = (...allowed: [Role, ...Role[]]) => routesFor<Actor>(allowed);
