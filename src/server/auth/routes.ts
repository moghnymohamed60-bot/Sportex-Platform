import {
  changePasswordSchema,
  completeSignupSchema,
  forgotPasswordSchema,
  loginCodeSchema,
  loginSchema,
  membershipSchema,
  resetPasswordSchema,
  startSignupSchema,
} from '@/shared';
import { forAnyRole, forEveryone, MINUTE } from '../http/route';
import { cookieName, readCookie } from './cookie';

const QUARTER = 15 * MINUTE;

export const authRoutes = [
  forEveryone.post(
    '/auth/login',
    { body: loginSchema, limit: [10, MINUTE], status: 200 },
    async ({ s, body, device, setSession }) => {
      const result = await s.auth.login(body, device);
      if ('loginId' in result) return result;
      setSession(result.session);
      return { user: result.user };
    },
  ),
  forEveryone.post(
    '/auth/login/code',
    { body: loginCodeSchema, limit: [10, MINUTE], status: 200 },
    async ({ s, body, device, setSession }) => {
      const { session, user } = await s.auth.loginCode(body, device);
      setSession(session);
      return { user };
    },
  ),
  forAnyRole.post(
    '/auth/change-password',
    { body: changePasswordSchema, limit: [10, QUARTER] },
    async ({ s, actor, body, device, setSession }) => {
      setSession(await s.auth.changePassword(actor, body, device));
    },
  ),
  forEveryone.post('/auth/logout', {}, async ({ s, request, setSession }) => {
    const name = cookieName(s.config.APP_URL);
    await s.sessions.close(readCookie(request.headers.get('cookie'), name));
    setSession(null);
  }),
  forEveryone.post(
    '/auth/forgot-password',
    { body: forgotPasswordSchema, limit: [5, QUARTER], status: 202 },
    ({ s, body }) => s.auth.forgotPassword(body.email),
  ),
  forEveryone.post(
    '/auth/reset-password',
    { body: resetPasswordSchema, limit: [10, QUARTER] },
    ({ s, body }) => s.auth.resetPassword(body),
  ),
  forAnyRole.get('/auth/me', {}, ({ s, actor }) => s.auth.me(actor.userId)),

  forEveryone.get('/signup/clubs', {}, ({ s }) => s.signup.clubs()),
  forEveryone.post(
    '/signup/verify',
    { body: membershipSchema, limit: [10, QUARTER], status: 200 },
    ({ s, body }) => s.signup.verify(body),
  ),
  forEveryone.post(
    '/signup/start',
    { body: startSignupSchema, limit: [10, QUARTER], status: 200 },
    ({ s, body }) => s.signup.start(body),
  ),
  forEveryone.post(
    '/signup/complete',
    { body: completeSignupSchema, limit: [20, QUARTER] },
    ({ s, body }) => s.signup.complete(body),
  ),
];
