import { sessionUserSchema } from '@/shared';
import { routes } from '@/server/routes';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { seedDemo } from '../../prisma/seed/seed.ts';
import type { Email } from '@/server/email/email.service';
import { createPrismaClient } from '@/server/db/client';
import { startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let emails: Email[];
let passwordHash: string;

beforeAll(async () => {
  await seedDemo(prisma, password);
  passwordHash = await hash(password);
  ({ app, emails } = startApp());
}, 60_000);
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

/** Each test gets its own user and its own address, so locks and rate limits do not mix. */
async function newUser(data: object = {}) {
  const club = await prisma.club.findUniqueOrThrow({ where: { slug: 'gezira' } });
  return prisma.user.create({
    data: {
      clubId: club.id,
      email: `${randomUUID()}@example.com`,
      role: 'MEMBER',
      status: 'ACTIVE',
      passwordHash,
      ...data,
    },
  });
}
let lastIp = 0;
function caller() {
  const ip = `10.0.0.${++lastIp}`;
  return (path: string, body: object) =>
    request(app).post(`/api/v1/auth/${path}`).set('X-Forwarded-For', ip).send(body);
}
const me = (cookie: string) => request(app).get('/api/v1/auth/me').set('Cookie', cookie);

it('logs in with one form and reports the role from the account', async () => {
  const post = caller();
  const coach = await post('login', { email: ' Ahmed.Samir@coach.gezira.club ', password });
  expect(coach.status).toBe(200);
  expect(sessionUserSchema.parse(coach.body.user)).toMatchObject({
    role: 'COACH',
    fullName: 'Ahmed Samir',
    staffNo: 'COA-2001',
    teamName: 'Basketball U16',
    memberType: null,
  });
  expect(JSON.stringify(coach.body)).not.toContain('argon2');

  const member = await post('login', { email: 'haya.tanany@example.com', password });
  expect(member.body.user).toMatchObject({ role: 'MEMBER', memberType: 'AFFILIATE' });
  const { body } = await me(member.cookie).expect(200);
  expect(sessionUserSchema.parse(body)).toEqual(member.body.user);
});

it('gives the same answer for a wrong password, an unknown email and an account that is not active', async () => {
  const post = caller();
  const user = await newUser();
  const pending = await newUser({ status: 'PENDING' });
  const deleted = await newUser({ deletedAt: new Date() });
  const answers = [
    await post('login', { email: user.email, password: 'wrong' }),
    await post('login', { email: 'nobody@example.com', password }),
    await post('login', { email: pending.email, password }),
    await post('login', { email: deleted.email, password }),
  ];
  for (const { status, body } of answers) {
    expect(status).toBe(401);
    expect(body).toEqual(answers[0]?.body);
  }
  expect(answers[0]?.body.code).toBe('AUTH_INVALID');
});

it('locks the account after five wrong passwords, also when they arrive together', async () => {
  const post = caller();
  const user = await newUser();
  const tries = await Promise.all(
    Array.from({ length: 8 }, () => post('login', { email: user.email, password: 'wrong' })),
  );
  expect(tries.filter(({ body }) => body.code === 'AUTH_INVALID')).toHaveLength(5);
  const locked = await post('login', { email: user.email, password });
  expect(locked.body.code).toBe('ACCOUNT_LOCKED');

  await prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(0) } });
  await post('login', { email: user.email, password }).expect(200);
});

it('limits how often one address can try to log in', async () => {
  const post = caller();
  const codes = [];
  for (let i = 0; i < 11; i++) {
    codes.push((await post('login', { email: 'nobody@example.com', password })).body.code);
  }
  expect(codes[9]).toBe('AUTH_INVALID');
  expect(codes[10]).toBe('RATE_LIMITED');
});

it('replaces the cookie after a while and ends the session when an old one is used later', async () => {
  const { email } = await newUser();
  const { cookie } = await caller()('login', { email, password });
  const [name, token = ''] = cookie.split('=');
  const { sessions } = app.services;
  expect(await sessions.rotate(token)).toBeNull();

  const where = { user: { email } };
  const old = new Date(Date.now() - 16 * 60_000);
  await prisma.webSession.updateMany({ where, data: { rotatedAt: old } });
  // Two requests at the same moment make one new cookie, and both still work.
  const next = await Promise.all([sessions.rotate(token), sessions.rotate(token)]);
  const [made] = next.filter((session) => session !== null);
  expect(next.filter(Boolean)).toHaveLength(1);
  await me(`${name}=${made?.token}`).expect(200);
  await me(cookie).expect(200);

  await prisma.webSession.updateMany({ where, data: { rotatedAt: old } });
  await me(cookie).expect(401);
  await me(`${name}=${made?.token}`).expect(401);
});

it('ends staff sessions within a working day', async () => {
  await caller()('login', { email: 'ahmed.samir@coach.gezira.club', password });
  const session = await prisma.webSession.findFirstOrThrow({
    where: { user: { email: 'ahmed.samir@coach.gezira.club' } },
    orderBy: { id: 'desc' },
  });
  expect(+session.expiresAt - Date.now()).toBeLessThanOrEqual(12 * 60 * 60_000);
});

it('ends only this session on log out', async () => {
  const post = caller();
  const { email } = await newUser();
  const phone = await post('login', { email, password });
  const tablet = await post('login', { email, password });
  const out = await post('logout', {}).set('Cookie', phone.cookie).expect(204);
  expect(out.headers.get('set-cookie')).toContain('1970');
  await me(phone.cookie).expect(401);
  await me(tablet.cookie).expect(200);
});

it('keeps the cookie away from scripts and refuses requests from other sites', async () => {
  const { email } = await newUser();
  const { cookie, headers } = await caller()('login', { email, password });
  expect(headers.get('set-cookie')).toMatch(/^__Host-sportex=.*HttpOnly; SameSite=Lax;.*Secure/);
  const read = () => request(app).post('/api/v1/notifications/read-all').set('Cookie', cookie);
  await read().set('Origin', 'https://evil.test').expect(403);
  await read().set('Origin', 'https://app.test').expect(204);
});

it('stops working at once when the account is removed', async () => {
  const user = await newUser();
  const { cookie } = await caller()('login', { email: user.email, password });
  await prisma.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
  await me(cookie).expect(401);
});

it('rejects a missing or made-up cookie', async () => {
  await request(app).get('/api/v1/auth/me').expect(401);
  await me('__Host-sportex=nonsense').expect(401);
});

it('resets the password once with the emailed link and ends open sessions', async () => {
  const post = caller();
  const { email } = await newUser();
  const session = await post('login', { email, password });
  await post('forgot-password', { email }).expect(202);
  const mail = await vi.waitFor(() => {
    const found = emails.find((item) => item.to === email);
    expect(found).toBeDefined();
    return found as Email;
  });
  const token = mail.text.match(/https:\/\/app\.test\/reset-password\?token=(\S+)/)?.[1];

  const weak = await post('reset-password', { token, password: 'password' }).expect(400);
  expect(weak.body.fields.password).toBeDefined();
  await post('reset-password', { token, password: 'New#Pass1' }).expect(204);
  await post('reset-password', { token, password: 'Other#Pass1' }).expect(404);
  await me(session.cookie).expect(401);
  await post('login', { email, password }).expect(401);
  await post('login', { email, password: 'New#Pass1' }).expect(200);
});

it('answers a reset request the same way for an unknown email and sends nothing', async () => {
  const before = emails.length;
  const { body } = await caller()('forgot-password', { email: 'nobody@example.com' }).expect(202);
  expect(body).toEqual({});
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(emails).toHaveLength(before);
});

it('refuses an expired reset link', async () => {
  const user = await newUser();
  const { createHash } = await import('node:crypto');
  await prisma.passwordReset.create({
    data: {
      userId: user.id,
      tokenHash: createHash('sha256').update('expired').digest('hex'),
      expiresAt: new Date(0),
    },
  });
  await caller()('reset-password', { token: 'expired', password: 'New#Pass1' }).expect(404);
});

it('lets nobody in without a login, except on the routes meant for that', async () => {
  const open = routes.filter(({ access }) => access === 'public').map(({ path }) => path);
  expect([...new Set(open)].sort()).toEqual([
    '/auth/forgot-password',
    '/auth/login',
    '/auth/login/code',
    '/auth/logout',
    '/auth/reset-password',
    '/files',
    '/payments/demo/:id',
    '/payments/return',
    '/payments/webhook/:provider',
    '/signup/clubs',
    '/signup/complete',
    '/signup/start',
    '/signup/verify',
  ]);
  for (const { method, path, access } of routes) {
    if (access === 'public') continue;
    const call = method.toLowerCase() as 'get';
    const { status } = await request(app)[call](`/api/v1${path}`);
    expect(status, `${method} ${path}`).toBe(401);
  }
});

it('asks for an emailed code when two-step verification is on', async () => {
  const post = caller();
  const user = await newUser({ twoStep: true });
  const { email } = user;
  const first = await post('login', { email, password });
  expect(first.status).toBe(200);
  expect(first.body).toEqual({ loginId: expect.any(String), email });
  const code = emails.findLast((sent) => sent.to === email)?.subject.slice(0, 6) as string;
  const { loginId } = first.body;
  const wrong = code === '000000' ? '000001' : '000000';
  expect((await post('login/code', { loginId, code: wrong })).body.code).toBe('CODE_INVALID');
  const done = await post('login/code', { loginId, code });
  expect(sessionUserSchema.parse(done.body.user).id).toBe(user.id);
  expect((await post('login/code', { loginId, code })).status).toBe(410);
});

it('changes the password, ends other logins and keeps this one', async () => {
  const post = caller();
  const { email } = await newUser();
  const here = await post('login', { email, password });
  const there = await post('login', { email, password });
  const change = (currentPassword: string, next: string) =>
    post('change-password', { currentPassword, password: next }).set('Cookie', here.cookie);
  expect((await change('Wrong#123', 'New#12345')).body.code).toBe('PASSWORD_WRONG');
  expect((await change(password, 'weak')).status).toBe(400);
  const changed = await change(password, 'New#12345');
  expect(changed.status).toBe(204);
  await me(changed.cookie).expect(200);
  await me(here.cookie).expect(401);
  await me(there.cookie).expect(401);
  expect((await post('login', { email, password })).status).toBe(401);
  expect((await post('login', { email, password: 'New#12345' })).status).toBe(200);
});
