import {
  gateVisitSchema,
  notificationPageSchema,
  visitorListSchema,
  visitorReviewPageSchema,
  visitorSchema,
  type Visitor,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { Clock } from '@/server/clock';
import { createPrismaClient } from '@/server/db/client';
import { normaliseCode, passCode } from '@/server/visitors/pass-code';
import { coveredUntil, gateProblem, visitStatus } from '@/server/visitors/visitor-rules';
import { startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let clubId: string;
let passwordHash: string;
let admin: Caller;
let gate: Caller;

type Caller = Awaited<ReturnType<typeof login>>;
let lastIp = 0;
async function login(email: string) {
  const ip = `10.8.0.${++lastIp}`;
  const server = app;
  const { cookie } = await request(server)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email, password })
    .expect(200);
  const send = (method: 'get' | 'post') => (path: string) =>
    request(server)[method](`/api/v1/${path}`).set('X-Forwarded-For', ip).set('Cookie', cookie);
  return {
    get: send('get'),
    post: send('post'),
    read: async <T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> =>
      schema.parse((await send('get')(path).expect(200)).body),
  };
}

async function user(role: 'MEMBER' | 'GATE' | 'ADMIN', club = clubId) {
  const email = `${randomUUID()}@example.com`;
  const { id } = await prisma.user.create({
    data: { clubId: club, email, role, status: 'ACTIVE', passwordHash },
  });
  return { email, id };
}

let lastNo = 0;
async function member(until: string | null = '2027-11-30', club = clubId) {
  const { email, id } = await user('MEMBER', club);
  const row = await prisma.member.create({
    data: {
      clubId: club,
      userId: id,
      membershipNo: `V${++lastNo}`,
      fullName: `Host ${lastNo}`,
      type: 'MAIN',
      gender: 'FEMALE',
      birthDate: new Date('1990-04-02'),
      memberSince: new Date('2024-09-01'),
    },
  });
  if (until) {
    const plan = await prisma.membershipPlan.findFirstOrThrow();
    await prisma.membership.create({
      data: {
        clubId: club,
        memberId: row.id,
        planId: plan.id,
        startsOn: new Date('2025-12-01'),
        endsOn: new Date(until),
        status: 'ACTIVE',
      },
    });
  }
  return { ...row, ...(await login(email)) };
}

const visitor = (change: object = {}) => ({
  name: 'Karim Sameh Fouad',
  nameAr: 'كريم سامح فؤاد',
  birthDate: '1998-05-20',
  phone: '01001234567',
  visitDate: '2026-12-16',
  ...change,
});
const invite = async (caller: Caller, change: object = {}) =>
  visitorSchema.parse((await caller.post('visitors').send(visitor(change)).expect(201)).body);
const answer = (id: string, body: object, by = admin) =>
  by.post(`admin/visitors/${id}/review`).send(body);
const get = (caller: Caller, { id }: { id: string }) =>
  caller.read(`visitors/${id}`, visitorSchema);
async function approved(caller: Caller, change: object = {}): Promise<Visitor & { code: string }> {
  const { id } = await invite(caller, change);
  await answer(id, { approve: true }).expect(200);
  const visit = await get(caller, { id });
  return { ...visit, code: visit.pass?.code as string };
}
const scan = (code: string, step: 'check' | 'enter' = 'enter', by = gate) =>
  by.post(`gate/passes/${step}`).send({ code });
const refused = async (code: string, error: string, by = gate) => {
  expect((await scan(code, 'check', by)).body.code).toBe(error);
  expect((await scan(code, 'enter', by)).body.code).toBe(error);
};
const onDay = (time: string) =>
  vi.spyOn(app.get(Clock), 'now').mockImplementation(() => new Date(time));
const openPage = (code: string) => app.services.visitors.shared(code);
const notices = async (caller: Caller) =>
  (await caller.read('notifications', notificationPageSchema)).items;

beforeAll(async () => {
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findUniqueOrThrow({ where: { slug: 'gezira' } })).id;
  passwordHash = await hash(password);
  ({ app } = startApp({ DEMO_NOW: '2026-12-05T09:41:00+02:00' }));
  admin = await login('admin@gezira.club');
  gate = await login('gate@gezira.club');
}, 60_000);
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('rules', () => {
  it('makes a code that only the secret, the pass and the day give', () => {
    const code = passCode('secret', 'pass', '2026-12-16');
    expect(code).toMatch(/^SPX(-[0-9A-HJKMNP-TV-Z]{4}){4}$/);
    expect(passCode('secret', 'pass', '2026-12-16')).toBe(code);
    expect(passCode('other', 'pass', '2026-12-16')).not.toBe(code);
    expect(passCode('secret', 'other', '2026-12-16')).not.toBe(code);
    expect(passCode('secret', 'pass', '2026-12-17')).not.toBe(code);
  });

  it('reads a code as people type it', () => {
    const code = passCode('secret', 'pass', '2026-12-16');
    expect(normaliseCode(` ${code.toLowerCase().replaceAll('-', ' ')} `)).toBe(code);
    expect(normaliseCode(code.slice(4).replaceAll('0', 'o').replaceAll('1', 'l'))).toBe(code);
    for (const wrong of ['', 'SPX', code.slice(0, -1), `${code}0`, 'https://example.com']) {
      expect(normaliseCode(wrong)).toBeNull();
    }
  });

  it('lets a pass in once, on its day, unless it was cancelled', () => {
    const pass = { visitDay: '2026-12-16', revokedAt: null, scannedAt: null };
    const at = new Date();
    expect(gateProblem(pass, '2026-12-16')).toBeNull();
    expect(gateProblem(pass, '2026-12-15')).toBe('PASS_WRONG_DAY');
    expect(gateProblem(pass, '2026-12-17')).toBe('PASS_WRONG_DAY');
    expect(gateProblem({ ...pass, scannedAt: at }, '2026-12-16')).toBe('PASS_USED');
    expect(gateProblem({ ...pass, revokedAt: at }, '2026-12-16')).toBe('PASS_CANCELLED');
  });

  it('ends an open invitation after its day, and keeps other answers', () => {
    const on = (status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED', today: string) =>
      visitStatus({ status, visitDay: '2026-12-16' }, today);
    expect(on('APPROVED', '2026-12-16')).toBe('APPROVED');
    expect(on('APPROVED', '2026-12-17')).toBe('EXPIRED');
    expect(on('PENDING', '2026-12-17')).toBe('EXPIRED');
    expect(on('COMPLETED', '2026-12-17')).toBe('COMPLETED');
    expect(on('REJECTED', '2026-12-17')).toBe('REJECTED');
  });

  it('counts a renewal that follows, but not one after a gap', () => {
    const now = { startsOn: '2025-12-01', endsOn: '2026-12-10' };
    const next = { startsOn: '2026-12-11', endsOn: '2027-12-10' };
    const later = { startsOn: '2026-12-15', endsOn: '2027-12-14' };
    expect(coveredUntil([next, now], '2026-12-05')).toBe('2027-12-10');
    expect(coveredUntil([now, later], '2026-12-05')).toBe('2026-12-10');
    expect(coveredUntil([now, later], '2026-12-12')).toBeNull();
    expect(coveredUntil([], '2026-12-05')).toBeNull();
  });
});

describe('inviting', () => {
  it('goes from the request to a used pass', async () => {
    const host = await member();
    const asked = await invite(host);
    expect(asked).toMatchObject({
      status: 'PENDING',
      pass: null,
      canCancel: true,
      invitedBy: { fullName: host.fullName, memberUntil: '2027-11-30' },
    });
    expect(asked.reference).toMatch(/^VIS-2612-\d{4}$/);
    expect((await notices(admin))[0]).toMatchObject({ title: 'New visitor request' });

    const waiting = await admin.read('admin/visitors?limit=50', visitorReviewPageSchema);
    expect(waiting.items.map(({ id }) => id)).toContain(asked.id);
    const { body } = await answer(asked.id, { approve: true }).expect(200);
    expect(body).not.toHaveProperty('pass');
    await answer(asked.id, { approve: false, note: 'No' }).expect(409);

    expect((await notices(host))[0]).toMatchObject({
      title: 'Visitor invitation confirmed',
      body: 'Karim Sameh Fouad can visit on Wednesday, 16 December. Tap to open the QR pass',
      deepLink: `/visitors/${asked.id}/pass`,
    });
    const confirmed = await get(host, asked);
    const code = confirmed.pass?.code as string;
    expect(confirmed.status).toBe('APPROVED');
    // The database can't give the code away.
    const row = await prisma.visitorPass.findUniqueOrThrow({ where: { inviteId: asked.id } });
    expect(JSON.stringify(row)).not.toContain(code);
    expect(row.expiresAt.toISOString()).toBe('2026-12-16T22:00:00.000Z');

    await refused(code, 'PASS_WRONG_DAY');
    onDay('2026-12-16T10:00:00+02:00');
    // Looking does not use the pass.
    await scan(code, 'check').expect(200);
    const seen = gateVisitSchema.parse((await scan(code.toLowerCase(), 'check').expect(200)).body);
    expect(seen).toMatchObject({ name: 'Karim Sameh Fouad', enteredAt: null });
    const entered = gateVisitSchema.parse((await scan(code).expect(200)).body);
    expect(entered.enteredAt).not.toBeNull();
    await refused(code, 'PASS_USED');
    expect(await get(host, asked)).toMatchObject({
      status: 'COMPLETED',
      pass: null,
      canCancel: false,
    });
    await host.post(`visitors/${asked.id}/cancel`).expect(409);
    vi.restoreAllMocks();
    expect((await notices(host)).map(({ title }) => title)).toContain('Your visitor has arrived');
  });

  it('lets only one of two gates in at the same moment', async () => {
    const { code } = await approved(await member());
    onDay('2026-12-16T10:00:00+02:00');
    const answers = await Promise.all([1, 2, 3, 4].map(() => scan(code)));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
  });

  it('refuses a cancelled pass, a pass after its day and a made-up code', async () => {
    const host = await member();
    const { id, code } = await approved(host);
    await host.post(`visitors/${id}/cancel`).expect(200);
    await host.post(`visitors/${id}/cancel`).expect(200);
    const late = await approved(host, { visitDate: '2026-12-10' });
    onDay('2026-12-16T00:01:00+02:00');
    await refused(code, 'PASS_CANCELLED');
    await refused(late.code, 'PASS_WRONG_DAY');
    await refused('SPX-0000-0000-0000-0000', 'PASS_INVALID');
    await refused('hello', 'PASS_INVALID');
    expect(await get(host, late)).toMatchObject({ status: 'EXPIRED', pass: null });
    await host.post(`visitors/${late.id}/cancel`).expect(409);
  });

  it('sends a refusal with its reason and allows another date', async () => {
    const host = await member();
    const { id } = await invite(host);
    await answer(id, { approve: false }).expect(400);
    await answer(id, { approve: false, note: 'The club is closed' }).expect(200);
    expect(await get(host, { id })).toMatchObject({
      status: 'REJECTED',
      reviewNote: 'The club is closed',
      canCancel: false,
    });
    expect((await notices(host))[0]?.body).toContain('The club is closed');
    await invite(host, { visitDate: '2026-12-17' });
  });

  it('checks the form', async () => {
    const host = await member();
    const wrong = [
      { visitDate: '2026-12-05' },
      { visitDate: '2026-12-20' },
      { visitDate: '2026-02-30' },
      { birthDate: '2026-12-06' },
      { name: 'كريم سامح' },
      { name: 'Karim <b>' },
      { nameAr: 'Karim' },
      { phone: 'call me' },
    ];
    for (const change of wrong) {
      const { body } = await host.post('visitors').send(visitor(change)).expect(400);
      expect(Object.keys(body.fields)).toEqual(Object.keys(change));
    }
    await invite(host, { visitDate: '2026-12-06', nameAr: undefined, phone: undefined });
    await invite(host, { visitDate: '2026-12-19' });
    // The same person on the same day would give two passes.
    await host
      .post('visitors')
      .send(visitor({ visitDate: '2026-12-19' }))
      .expect(409);
  });

  it('needs a membership that covers the day', async () => {
    const none = await member(null);
    const { body } = await none.post('visitors').send(visitor()).expect(403);
    expect(body.code).toBe('MEMBERSHIP_INACTIVE');
    expect(await none.read('visitors', visitorListSchema)).toMatchObject({ memberUntil: null });
    const ending = await member('2026-12-10');
    await ending.post('visitors').send(visitor()).expect(403);
    await invite(ending, { visitDate: '2026-12-10' });
    expect(await ending.read('visitors', visitorListSchema)).toMatchObject({
      firstDay: '2026-12-06',
      lastDay: '2026-12-19',
      memberUntil: '2026-12-10',
      items: [{ status: 'PENDING' }],
    });
  });

  it('numbers requests that arrive together one after another', async () => {
    const host = await member();
    const all = await Promise.all(
      ['06', '07', '08', '09'].map((day) => invite(host, { visitDate: `2026-12-${day}` })),
    );
    expect(new Set(all.map(({ reference }) => reference)).size).toBe(4);
  });

  it('keeps members, roles and clubs apart', async () => {
    const host = await member();
    const { id, code } = await approved(host);
    const other = await member();
    await other.get(`visitors/${id}`).expect(404);
    await other.post(`visitors/${id}/cancel`).expect(404);
    for (const path of ['gate/passes/check', 'gate/passes/enter']) {
      await host.post(path).send({ code }).expect(403);
    }
    await host.get('admin/visitors').expect(403);
    await gate.get('admin/visitors').expect(403);
    await gate.get('visitors').expect(403);

    const club = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
    const theirAdmin = await login((await user('ADMIN', club.id)).email);
    const theirGate = await login((await user('GATE', club.id)).email);
    expect((await theirAdmin.get('admin/visitors').expect(200)).body.items).toEqual([]);
    const fresh = await invite(host, { visitDate: '2026-12-18' });
    await answer(fresh.id, { approve: true }, theirAdmin).expect(404);
    onDay('2026-12-16T10:00:00+02:00');
    await refused(code, 'PASS_INVALID', theirGate);
  });
});

describe('the shared page', () => {
  it('shows the pass without private details, until it ends', async () => {
    const host = await member();
    const visit = await approved(host, { phone: '01009998887' });
    expect(visit.pass?.shareUrl).toBe(`https://app.test/visitor-pass/${visit.code}`);
    const pass = await openPage(visit.code);
    expect(pass).toMatchObject({ code: visit.code, visitDay: '2026-12-16' });
    for (const hidden of ['1998', '01009998887', host.membershipNo]) {
      expect(JSON.stringify(pass)).not.toContain(hidden);
    }
    expect(await openPage('SPX-0000-0000-0000-0000')).toBeNull();
    await host.post(`visitors/${visit.id}/cancel`).expect(200);
    expect(await openPage(visit.code)).toBeNull();
  });
});

it('ends the invitations of an account that closes', async () => {
  const host = await member();
  const { id } = await approved(host);
  await host.post('members/me/delete').send({ password }).expect(204);
  const row = await prisma.visitorInvite.findUniqueOrThrow({
    where: { id },
    include: { visitorPass: true },
  });
  expect(row.status).toBe('CANCELLED');
  expect(row.visitorPass?.revokedAt).not.toBeNull();
});
