import 'server-only';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import type { Route } from 'next';
import type { Role } from '@/shared';
import { services } from './app';
import type { Actor } from './auth/actor';
import { cookieName } from './auth/cookie';
import { AppError } from './errors';

export const HOME: Record<Role, Route> = {
  MEMBER: '/home',
  COACH: '/coach',
  CLUB_ADMIN: '/admin',
  DOCTOR: '/doctor',
  GATE: '/gate',
} as Record<Role, Route>;

/** Who opened this page, or null. Asked once for each request. */
export const viewer = cache(async (): Promise<Actor | null> => {
  const { config, sessions } = services();
  return sessions.actor((await cookies()).get(cookieName(config.APP_URL))?.value);
});

/** Every page of an area starts with this. A layout alone would not protect its pages. */
export async function requireRole(...roles: Role[]): Promise<Actor> {
  const actor = await viewer();
  if (!actor) {
    const path = (await headers()).get('x-path') ?? '/';
    redirect(`/login?next=${encodeURIComponent(path)}` as Route);
  }
  if (!roles.includes(actor.role)) redirect(HOME[actor.role]);
  return actor;
}

/** Shows the "not found" page for a record that is missing or belongs to someone else. */
export async function orNotFound<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof AppError && [404, 403, 400].includes(error.status)) notFound();
    throw error;
  }
}
