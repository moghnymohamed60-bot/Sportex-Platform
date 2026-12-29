import { ageOn, signupMemberSchema, todayIn } from '@/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { seedDemo } from '../../prisma/seed/seed.ts';
import type { Email } from '@/server/email/email.service';
import { createPrismaClient } from '@/server/db/client';
import { startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let emails: Email[];
let clubId: string;

beforeAll(async () => {
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findUniqueOrThrow({ where: { slug: 'gezira' } })).id;
  ({ app, emails } = startApp());
}, 60_000);
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

let lastNo = 0;
async function newMember(data: object = {}) {
  const member = await prisma.member.create({
    data: {
      clubId,
      membershipNo: `T${++lastNo}`,
      fullName: 'Test Member',
      email: `${randomUUID()}@example.com`,
      type: 'AFFILIATE',
      gender: 'FEMALE',
      birthDate: new Date('1998-10-02'),
      memberSince: new Date('2024-09-01'),
      ...data,
    },
  });
  const { membershipNo } = member;
  const identity = { clubId: member.clubId, membershipNo, birthDate: '1998-10-02' };
  return { ...member, email: member.email as string, identity };
}
let lastIp = 0;
function caller() {
  const ip = `10.1.0.${++lastIp}`;
  return (path: string, body: object) =>
    request(app).post(`/api/v1/${path}`).set('X-Forwarded-For', ip).send(body);
}
const codeFor = (email: string) =>
  emails.findLast((sent) => sent.to === email)?.subject.slice(0, 6) as string;
const wrong = (code: string) => (code === '000000' ? '000001' : '000000');

it('signs up a member with the birth date and the emailed code, who can then log in', async () => {
  const post = caller();
  const member = await newMember();
  const found = await post('signup/verify', member.identity);
  expect(found.status).toBe(200);
  expect(signupMemberSchema.parse(found.body)).toMatchObject({
    fullName: 'Test Member',
    type: 'AFFILIATE',
    age: ageOn(todayIn(), '1998-10-02'),
  });
  const started = await post('signup/start', {
    ...member.identity,
    email: member.email.toUpperCase(),
  });
  expect(started.status).toBe(200);
  const { signupId } = started.body;
  const code = codeFor(member.email);
  expect(code).toMatch(/^\d{6}$/);

  expect((await post('signup/complete', { signupId, code: wrong(code), password })).body.code).toBe(
    'CODE_INVALID',
  );
  expect((await post('signup/complete', { signupId, code, password: 'weak' })).status).toBe(400);
  expect((await post('signup/complete', { signupId, code, password })).status).toBe(204);
  expect((await post('signup/complete', { signupId, code, password })).body.code).toBe(
    'CODE_EXPIRED',
  );
  const login = await post('auth/login', { email: member.email, password });
  expect(login.body.user).toMatchObject({ role: 'MEMBER', fullName: 'Test Member' });
});

it('refuses details that do not match, and a member of another club', async () => {
  const post = caller();
  const other = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
  const member = await newMember();
  for (const change of [
    { birthDate: '1998-10-03' },
    { membershipNo: 'NOPE' },
    { clubId: other.id },
  ]) {
    const answer = await post('signup/verify', { ...member.identity, ...change });
    expect(answer.body.code).toBe('MEMBERSHIP_NOT_MATCHED');
  }
});

it('sends a code only to the email in the club record', async () => {
  const post = caller();
  const member = await newMember();
  const none = await newMember({ email: null });
  const before = emails.length;
  for (const { identity } of [member, none]) {
    const answer = await post('signup/start', { ...identity, email: 'thief@example.com' });
    expect(answer.body.code).toBe('EMAIL_NOT_ON_RECORD');
  }
  expect(emails).toHaveLength(before);
});

it('refuses a member who already has an account', async () => {
  const answer = await caller()('signup/start', {
    clubId,
    membershipNo: '204518',
    birthDate: '2010-03-14',
    email: 'haya.tanany@example.com',
  });
  expect(answer.status).toBe(409);
  expect(answer.body).toMatchObject({ code: 'EMAIL_TAKEN', fields: { email: expect.any(String) } });
});

it('needs guardian consent for a member under 18', async () => {
  const child = { birthDate: new Date('2015-05-05') };
  const post = caller();
  const without = await newMember(child);
  const withConsent = await newMember({ ...child, guardianConsentAt: new Date() });
  const verify = ({ identity }: typeof without) =>
    post('signup/verify', { ...identity, birthDate: '2015-05-05' });
  expect((await verify(without)).body.code).toBe('GUARDIAN_CONSENT_REQUIRED');
  expect((await verify(withConsent)).status).toBe(200);
});

it('stops a code after five wrong guesses, also when they arrive together', async () => {
  const member = await newMember();
  const post = caller();
  const start = { ...member.identity, email: member.email };
  const { signupId } = (await post('signup/start', start)).body;
  const code = codeFor(member.email);
  const guesses = await Promise.all(
    Array.from({ length: 8 }, () =>
      post('signup/complete', { signupId, code: wrong(code), password }),
    ),
  );
  expect(guesses.filter((guess) => guess.body.code === 'CODE_INVALID')).toHaveLength(5);
  expect((await post('signup/complete', { signupId, code, password })).body.code).toBe(
    'CODE_EXPIRED',
  );
});

it('accepts only the newest code, until it expires', async () => {
  const member = await newMember();
  const post = caller();
  const start = { ...member.identity, email: member.email };
  const first = (await post('signup/start', start)).body.signupId;
  const firstCode = codeFor(member.email);
  const second = (await post('signup/start', start)).body.signupId;
  const complete = (signupId: string, code: string) =>
    post('signup/complete', { signupId, code, password });
  expect((await complete(first, firstCode)).body.code).toBe('CODE_EXPIRED');
  await prisma.otpCode.update({ where: { id: second }, data: { expiresAt: new Date(0) } });
  expect((await complete(second, codeFor(member.email))).body.code).toBe('CODE_EXPIRED');
});

it('creates one account when the same code arrives twice at once', async () => {
  const member = await newMember();
  const post = caller();
  const { signupId } = (await post('signup/start', { ...member.identity, email: member.email }))
    .body;
  const body = { signupId, code: codeFor(member.email), password };
  const answers = await Promise.all([post('signup/complete', body), post('signup/complete', body)]);
  expect(answers.filter((answer) => answer.status === 204)).toHaveLength(1);
  expect(await prisma.user.count({ where: { email: member.email } })).toBe(1);
});

it('limits birth date guesses for one member across addresses', async () => {
  const { identity } = await newMember();
  const statuses = [];
  for (let i = 0; i < 11; i++) {
    const guess = { ...identity, birthDate: '1990-01-01' };
    statuses.push((await caller()('signup/verify', guess)).status);
  }
  expect(statuses).toEqual([...Array(10).fill(404), 429]);
});

it('counts age in full years', () => {
  expect(ageOn('2026-03-13', '2010-03-14')).toBe(15);
  expect(ageOn('2026-03-14', '2010-03-14')).toBe(16);
  expect(todayIn('Africa/Cairo', new Date('2026-12-28T22:30:00Z'))).toBe('2026-12-29');
});

it('leaves the demo member for sign-up without a login', async () => {
  const nadine = await prisma.member.findFirstOrThrow({ where: { membershipNo: '204540' } });
  expect(nadine).toMatchObject({ email: 'nadine.mostafa@example.com', userId: null });
  expect(await prisma.user.count({ where: { email: 'nadine.mostafa@example.com' } })).toBe(0);
});
