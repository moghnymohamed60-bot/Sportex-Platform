import 'server-only';
import { config } from './config.ts';

let offset: number | undefined;

/**
 * The time that club content is shown for. Logins, codes and expiry use the real clock,
 * so a demo date never makes one of them last longer.
 */
export function clubNow(): Date {
  const { DEMO_NOW } = config();
  offset ??= DEMO_NOW ? Date.parse(DEMO_NOW) - Date.now() : 0;
  return new Date(Date.now() + offset);
}
