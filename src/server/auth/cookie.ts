/** `__Host-` makes the browser refuse the cookie from another address or without HTTPS. */
export const cookieName = (appUrl: string) =>
  appUrl.startsWith('https:') ? '__Host-sportex' : 'sportex';

export function readCookie(header: string | null, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const [key, value] = part.trim().split('=');
    if (key === name) return value;
  }
}

export function sessionCookie(
  appUrl: string,
  session: { token: string; expiresAt: Date } | null,
): string {
  return [
    `${cookieName(appUrl)}=${session?.token ?? ''}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Expires=${(session?.expiresAt ?? new Date(0)).toUTCString()}`,
    ...(appUrl.startsWith('https:') ? ['Secure'] : []),
  ].join('; ');
}
