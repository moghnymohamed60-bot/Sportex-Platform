import { type NextRequest, NextResponse } from 'next/server';
import { services } from './server/app';
import { cookieName } from './server/auth/cookie';

const development = process.env.NODE_ENV === 'development';

/**
 * Runs before every page. It replaces the session token when it is due and sets the content
 * security policy. Who may open a page is decided by the page itself (see server/page.ts).
 */
export async function proxy(request: NextRequest) {
  const { config, sessions } = services();
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64');
  const files = config.S3_PUBLIC_ENDPOINT ? ` ${new URL(config.S3_PUBLIC_ENDPOINT).origin}` : '';
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    // React writes the blur of a photo and the width of a bar as style attributes.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${files}`,
    `connect-src 'self'${files}`,
    `form-action 'self'${files}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');

  const name = cookieName(config.APP_URL);
  const token = request.cookies.get(name)?.value;
  const session = token ? await sessions.rotate(token) : null;
  // The page reads the new token, the browser stores it.
  if (session) request.cookies.set(name, session.token);

  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  headers.set('x-path', request.nextUrl.pathname + request.nextUrl.search);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', policy);
  if (session) {
    response.cookies.set(name, session.token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: config.APP_URL.startsWith('https:'),
      expires: session.expiresAt,
    });
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api/|_next/|images/|.*\\.(?:svg|png|ico|webp|avif|txt)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
