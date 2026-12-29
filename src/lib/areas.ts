import type { Role } from '@/shared';

/** The start page of each role. */
export const HOME: Record<Role, string> = {
  MEMBER: '/home',
  COACH: '/coach',
  ADMIN: '/admin',
  DOCTOR: '/doctor',
  GATE: '/gate',
};
/** Pages of the staff start with their area. Everything else is for members. */
const areaOf = (path: string) =>
  path.match(/^\/(coach|admin|doctor|gate)(?=[/?]|$)/)?.[0] ?? '/home';

/** Where to go after the login: the page that was asked for, if this role may open it. */
export function afterLogin(role: Role, next: string | null | undefined): string {
  // "//other.site" and "/\other.site" would leave this website.
  const inside = next && /^\/(?![/\\])/.test(next) && next !== '/';
  return inside && areaOf(next) === HOME[role] ? next : HOME[role];
}
