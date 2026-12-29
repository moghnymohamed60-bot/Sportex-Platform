import {
  documentTypes,
  documentUploadSchema,
  familyRecordSchema,
  familySchema,
  foundFamilySchema,
  joinOptionsSchema,
  maxDocumentBytes,
  membershipOverviewSchema,
  membershipSwitchSchema,
  notificationPageSchema,
  registrationReviewPageSchema,
  registrationSchema,
  renewalOptionsSchema,
  renewalSchema,
  sportListSchema,
  sportTeamsSchema,
  switchReviewDetailSchema,
  switchReviewPageSchema,
  type DocumentType,
  type Renewal,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { AccountService } from '@/server/member/account.service';
import { SwitchService } from '@/server/membership/switch.service';
import { MockPaymentProvider } from '@/server/payments/mock.provider';
import { createPrismaClient } from '@/server/db/client';
import { type FakeStorage, startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let files: FakeStorage;
let provider: MockPaymentProvider;
let clubId: string;
let planId: string;
let passwordHash: string;
let admin: Caller;

type Caller = Awaited<ReturnType<typeof login>>;
let lastIp = 0;
async function login(email: string) {
  const ip = `10.6.0.${++lastIp}`;
  const server = app;
  const { cookie } = await request(server)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email, password })
    .expect(200);
  const send =
    (method: 'get' | 'post' | 'delete') =>
    (path: string, key: string = randomUUID()) =>
      request(server)
        [method](`/api/v1/${path}`)
        .set('X-Forwarded-For', ip)
        .set('Idempotency-Key', key)
        .set('Cookie', cookie);
  return {
    get: send('get'),
    post: send('post'),
    delete: send('delete'),
    read: async <T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> =>
      schema.parse((await send('get')(path).expect(200)).body),
  };
}

let lastNo = 0;
async function person(change: object = {}) {
  const no = `P${++lastNo}`;
  return prisma.member.create({
    data: {
      clubId,
      membershipNo: no,
      fullName: `Person ${lastNo}`,
      type: 'AFFILIATE',
      gender: 'FEMALE',
      birthDate: new Date('1990-04-02'),
      memberSince: new Date('2024-09-01'),
      ...change,
    },
  });
}
async function member(change: object = {}) {
  const email = `${randomUUID()}@example.com`;
  const user = await prisma.user.create({
    data: { clubId, email, role: 'MEMBER', status: 'ACTIVE', passwordHash },
  });
  const row = await person({ userId: user.id, email, ...change });
  return { ...row, userId: user.id, ...(await login(email)) };
}
const link = (ownerId: string, memberId: string, relation: 'SON' | 'DAUGHTER' | 'SISTER') =>
  prisma.familyLink.create({ data: { clubId, ownerId, memberId, relation } });
const child = { birthDate: new Date('2015-05-01') };

const notices = async (caller: Caller) =>
  (await caller.read('notifications', notificationPageSchema)).items.map(({ title }) => title);

beforeAll(async () => {
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findUniqueOrThrow({ where: { slug: 'gezira' } })).id;
  passwordHash = await hash(password);
  ({ app, files } = startApp({ DEMO_NOW: '2026-12-05T09:41:00+02:00' }));
  provider = app.get(MockPaymentProvider);
  planId = (
    await prisma.membershipPlan.findFirstOrThrow({ where: { clubId, memberType: 'AFFILIATE' } })
  ).id;
  admin = await login('admin@gezira.club');
}, 60_000);
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('joining a sport', () => {
  let sportId: string;
  const newTeam = (change: object = {}) =>
    prisma.team.create({
      data: {
        clubId,
        sportId,
        name: `Team ${randomUUID()}`,
        kind: 'TEAM',
        bornFrom: 2014,
        bornTo: 2015,
        capacity: 2,
        season: '2026-2027',
        ...change,
      },
    });
  const join = (caller: Caller, teamId: string, memberId: string, change: object = {}) =>
    caller.post('registrations').send({ teamId, memberId, ...change });
  const answer = (id: string, body: object) =>
    admin.post(`admin/registrations/${id}/review`).send(body);

  beforeAll(async () => {
    sportId = (await prisma.sport.findFirstOrThrow({ where: { clubId, slug: 'football' } })).id;
  });

  it('lists the sports, their teams and the one you play', async () => {
    const haya = await login('haya.tanany@example.com');
    const { sports } = await haya.read('sports', sportListSchema);
    expect(sports).toHaveLength(22);
    expect(sports.find(({ slug }) => slug === 'basketball')).toMatchObject({
      playsIn: 'Under 16',
      hasTeams: true,
      programmeId: null,
    });
    const single = sports.filter(({ hasTeams }) => !hasTeams);
    expect(single).toHaveLength(11);
    expect(single.every(({ programmeId }) => programmeId)).toBe(true);
    const football = await haya.read(`sports/${sportId}/teams`, sportTeamsSchema);
    expect(football.birthYear).toBe(2010);
    expect(football.teams.map(({ name }) => name).slice(0, 2)).toEqual(['Academy 6', 'Academy 7']);
  });

  it('registers a child, and the club approves', async () => {
    const parent = await member();
    const son = await person({ ...child, gender: 'MALE' });
    await link(parent.id, son.id, 'SON');
    const team = await newTeam();
    const options = await parent.read(`teams/${team.id}/join`, joinOptionsSchema);
    expect(options.people).toMatchObject([
      { you: true, state: 'OPEN', outsideAgeGroup: true, canConsent: false },
      { memberId: son.id, age: 11, state: 'NEEDS_CONSENT', canConsent: true },
    ]);
    const refused = await join(parent, team.id, son.id).expect(403);
    expect(refused.body.code).toBe('GUARDIAN_CONSENT_REQUIRED');

    const asked = await join(parent, team.id, son.id, { guardianConsent: true }).expect(201);
    const sent = registrationSchema.parse(asked.body);
    expect(sent).toMatchObject({ status: 'PENDING', outsideAgeGroup: false });
    const row = await prisma.member.findUniqueOrThrow({ where: { id: son.id } });
    expect(row.guardianConsentAt).not.toBeNull();
    // A second tap does not make a second request.
    const again = await join(parent, team.id, son.id).expect(201);
    expect(again.body.id).toBe(sent.id);
    expect((await parent.read('sports', sportListSchema)).waiting).toHaveLength(1);

    const queue = await admin.read('admin/registrations', registrationReviewPageSchema);
    expect(queue.items.find(({ id }) => id === sent.id)).toMatchObject({
      requestedBy: parent.fullName,
      players: 0,
      capacity: 2,
    });
    await answer(sent.id, { approve: true }).expect(200);
    await answer(sent.id, { approve: true }).expect(409);
    expect(await parent.read(`registrations/${sent.id}`, registrationSchema)).toMatchObject({
      status: 'APPROVED',
    });
    expect(await notices(parent)).toEqual(['Registration approved', 'Registration request sent']);
    expect(await notices(admin)).toContain('New registration request');
    const player = await prisma.teamPlayer.findFirst({ where: { memberId: son.id } });
    expect(player?.joinedOn.toISOString().slice(0, 10)).toBe('2026-12-05');
    expect((await join(parent, team.id, son.id).expect(409)).body.code).toBe('ALREADY_IN_TEAM');
  });

  it('refuses a full team, also when the last place goes during the wait', async () => {
    const [first, second, third] = [await member(), await member(), await member()];
    const team = await newTeam({ capacity: 1 });
    const one = await join(first, team.id, first.id).expect(201);
    const two = await join(second, team.id, second.id).expect(201);
    const answers = await Promise.all(
      [one, two].map(({ body }) => answer(body.id, { approve: true })),
    );
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(answers.find(({ status }) => status === 409)?.body.code).toBe('TEAM_FULL');
    expect((await join(third, team.id, third.id).expect(409)).body.code).toBe('TEAM_FULL');
    const { people } = await third.read(`teams/${team.id}/join`, joinOptionsSchema);
    expect(people[0]?.state).toBe('TEAM_FULL');
  });

  it('needs a reason to refuse, and lets the person ask again', async () => {
    const caller = await member();
    const team = await newTeam();
    const { body } = await join(caller, team.id, caller.id).expect(201);
    expect(body.outsideAgeGroup).toBe(true);
    await answer(body.id, { approve: false }).expect(400);
    await answer(body.id, { approve: false, note: 'Try Under 14' }).expect(200);
    expect(await caller.read(`registrations/${body.id}`, registrationSchema)).toMatchObject({
      status: 'REJECTED',
      note: 'Try Under 14',
    });
    const again = await join(caller, team.id, caller.id).expect(201);
    expect(again.body).toMatchObject({ id: body.id, status: 'PENDING', note: null });
  });

  it('protects children, teams for one gender, and other people', async () => {
    const caller = await member();
    const stranger = await person(child);
    const team = await newTeam({ gender: 'MALE' });
    await join(caller, team.id, stranger.id).expect(404);
    await join(caller, team.id, caller.id).expect(409);
    const minor = await member(child);
    const refused = await join(minor, (await newTeam()).id, minor.id, {
      guardianConsent: true,
    }).expect(403);
    expect(refused.body.code).toBe('GUARDIAN_CONSENT_REQUIRED');
    // A sister can't agree in place of a parent.
    await link(caller.id, stranger.id, 'SISTER');
    await join(caller, (await newTeam()).id, stranger.id, { guardianConsent: true }).expect(403);

    const { body } = await join(caller, (await newTeam()).id, caller.id).expect(201);
    await minor.get(`registrations/${body.id}`).expect(404);
    await caller.get('admin/registrations').expect(403);
    await caller.post(`admin/registrations/${body.id}/review`).send({ approve: true }).expect(403);
  });

  it('keeps clubs apart', async () => {
    const other = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
    const sport = await prisma.sport.create({
      data: { clubId: other.id, name: 'Chess', slug: 'chess', category: 'INDIVIDUAL' },
    });
    const team = await newTeam({ clubId: other.id, sportId: sport.id });
    const caller = await member();
    await caller.get(`sports/${sport.id}/teams`).expect(404);
    await caller.get(`teams/${team.id}/join`).expect(404);
    await join(caller, team.id, caller.id).expect(404);
    const outsider = await person({ clubId: other.id });
    await caller
      .post('family/find')
      .send({ number: outsider.membershipNo, birthDate: '1990-04-02' })
      .expect(404);
    const registration = await prisma.teamRegistration.create({
      data: {
        clubId: other.id,
        teamId: team.id,
        memberId: outsider.id,
        requestedById: caller.userId,
      },
    });
    await answer(registration.id, { approve: true }).expect(404);
  });
});

describe('family', () => {
  it('finds a person by number and birth date, adds and removes them', async () => {
    const parent = await member();
    const daughter = await person({ ...child, nationalId: '31505010100017' });
    const find = (number: string, birthDate: string) =>
      parent.post('family/find').send({ number, birthDate });
    const wrong = await find(daughter.membershipNo, '2015-05-02').expect(404);
    expect(wrong.body.code).toBe('MEMBERSHIP_NOT_MATCHED');
    await find(parent.membershipNo, '1990-04-02').expect(409);
    const found = foundFamilySchema.parse(
      (await find('31505010100017', '2015-05-01').expect(200)).body,
    );
    expect(found).toMatchObject({ age: 11, relations: ['DAUGHTER', 'SISTER'] });

    const input = { number: daughter.membershipNo, birthDate: '2015-05-01' };
    await parent
      .post('family')
      .send({ ...input, relation: 'MOTHER' })
      .expect(400);
    const added = await parent
      .post('family')
      .send({ ...input, relation: 'DAUGHTER' })
      .expect(201);
    expect(familySchema.parse(added.body).people).toMatchObject([
      { id: parent.id, relation: null, active: false },
      { id: daughter.id, relation: 'DAUGHTER' },
    ]);
    await parent
      .post('family')
      .send({ ...input, relation: 'DAUGHTER' })
      .expect(409);

    const record = await parent.read(`family/${daughter.id}`, familyRecordSchema);
    expect(record).toMatchObject({ attendance: { attended: 0, total: 0 }, teams: [], upNext: [] });
    await parent.delete(`family/${daughter.id}`).expect(204);
    await parent.delete(`family/${daughter.id}`).expect(204);
    await parent.get(`family/${daughter.id}`).expect(404);
    expect(await notices(parent)).toHaveLength(2);
  });

  it('keeps the main member in the family of an affiliate', async () => {
    const haya = await login('haya.tanany@example.com');
    const { people } = await haya.read('family', familySchema);
    const main = people.find(({ type }) => type === 'MAIN');
    await haya.delete(`family/${main?.id}`).expect(403);
  });

  it('shows the record of a player, and only to their family', async () => {
    const ahmed = await login('ahmed.tanany@example.com');
    const { people } = await ahmed.read('family', familySchema);
    const haya = people.find(({ memberNo }) => memberNo === '204518');
    const record = await ahmed.read(`family/${haya?.id}`, familyRecordSchema);
    expect(record.teams.map(({ name }) => name)).toEqual(['Basketball U16']);
    expect(record.attendance.total).toBeGreaterThan(0);
    expect(record.upNext).toHaveLength(3);
    await (await member()).get(`family/${haya?.id}`).expect(404);
  });

  it('limits how often a birth date can be guessed', async () => {
    const caller = await member();
    const guess = () =>
      caller.post('family/find').send({ number: 'NOBODY', birthDate: '2015-05-01' });
    for (let index = 0; index < 10; index++) await guess().expect(404);
    await guess().expect(429);
  });
});

describe('renewing', () => {
  const paid = (memberId: string, startsOn: string, endsOn: string) =>
    prisma.membership.create({
      data: {
        clubId,
        memberId,
        planId,
        startsOn: new Date(startsOn),
        endsOn: new Date(endsOn),
        status: 'ACTIVE',
      },
    });
  const renew = async (
    caller: Caller,
    ids: string[],
    method: 'CARD' | 'WALLET' | 'AT_CLUB' = 'CARD',
    key?: string,
  ) =>
    renewalSchema.parse(
      (
        await caller
          .post('renewals', key)
          .send({ items: ids.map((memberId) => ({ memberId, planId })), method })
          .expect(201)
      ).body,
    );
  const settle = async ({ id }: Renewal, failure?: 'PAYMENT_FAILED') => {
    const payment = await prisma.payment.findFirstOrThrow({
      where: { renewalId: id },
      orderBy: { id: 'desc' },
    });
    const { body, query } = provider.result(payment, failure);
    await request(app)
      .post('/api/v1/payments/webhook/mock')
      .set('X-Forwarded-For', '10.7.0.1')
      .query(query)
      .send(body)
      .expect(200);
    return payment;
  };
  const get = (caller: Caller, { id }: Renewal) => caller.read(`renewals/${id}`, renewalSchema);
  const overview = (caller: Caller) => caller.read('membership', membershipOverviewSchema);

  it('shows the membership card of the demo member', async () => {
    const haya = await login('haya.tanany@example.com');
    expect(await overview(haya)).toMatchObject({
      period: { startsOn: '2026-12-01', endsOn: '2027-11-30' },
      renewedUntil: null,
      linkedTo: { fullName: 'Ahmed Tanany', memberNo: '204515' },
      annualFeePiastres: 150_000,
      lastPayment: { amountPiastres: 150_000 },
      canSwitch: false,
      switchRequest: null,
    });
  });

  it('renews a family once the payment succeeds', async () => {
    const caller = await member();
    const son = await person(child);
    await link(caller.id, son.id, 'SON');
    await paid(caller.id, '2026-12-01', '2027-11-30');
    const { people } = await caller.read('renewals/options', renewalOptionsSchema);
    expect(people.map(({ plans }) => plans[0]?.period.startsOn)).toEqual([
      '2027-12-01',
      '2026-12-05',
    ]);

    const key = randomUUID();
    const renewal = await renew(caller, [caller.id, son.id], 'CARD', key);
    expect(renewal).toMatchObject({ completed: false, amountPiastres: 300_000 });
    expect(renewal.payment?.checkoutUrl).toContain('/demo-payment/');
    expect((await renew(caller, [caller.id, son.id], 'CARD', key)).id).toBe(renewal.id);

    await settle(renewal, 'PAYMENT_FAILED');
    expect(await get(caller, renewal)).toMatchObject({
      completed: false,
      payment: { status: 'FAILED', failure: 'PAYMENT_FAILED' },
    });
    expect((await overview(caller)).renewedUntil).toBeNull();

    await caller.post(`renewals/${renewal.id}/pay`).send({ method: 'WALLET' }).expect(201);
    await settle(renewal);
    await settle(renewal);
    expect(await get(caller, renewal)).toMatchObject({
      completed: true,
      people: [
        { startsOn: '2027-12-01', endsOn: '2028-11-30' },
        { startsOn: '2026-12-05', endsOn: '2027-12-04' },
      ],
    });
    expect(await overview(caller)).toMatchObject({
      period: { endsOn: '2027-11-30' },
      renewedUntil: '2028-11-30',
      lastPayment: { amountPiastres: 300_000 },
    });
    expect(await notices(caller)).toEqual(['Membership renewed']);
    // The next year is paid, so there is nothing more to renew.
    await caller
      .post('renewals')
      .send({ items: [{ memberId: caller.id, planId }], method: 'CARD' })
      .expect(409);
  });

  it('gives the money back when somebody else has already renewed the person', async () => {
    const [mother, father] = [await member(), await member({ gender: 'MALE' })];
    const son = await person(child);
    await paid(son.id, '2026-12-01', '2027-11-30');
    await link(mother.id, son.id, 'SON');
    await link(father.id, son.id, 'SON');
    const orders = [await renew(mother, [son.id]), await renew(father, [son.id])];
    await Promise.all(orders.map((order) => settle(order)));
    const states = [
      await get(mother, orders[0] as Renewal),
      await get(father, orders[1] as Renewal),
    ];
    expect(states.map(({ completed }) => completed).sort()).toEqual([false, true]);
    expect(await prisma.membership.count({ where: { memberId: son.id, status: 'ACTIVE' } })).toBe(
      2,
    );
    const refunds = await prisma.refund.findMany({
      where: { payment: { renewalId: { in: orders.map(({ id }) => id) } } },
    });
    expect(refunds).toMatchObject([{ amountPiastres: 150_000, status: 'SUCCEEDED' }]);
  });

  it('counts a payment at the club only after the desk records it', async () => {
    const caller = await member();
    const first = await renew(caller, [caller.id], 'AT_CLUB');
    expect(first).toMatchObject({ completed: false, payment: { method: 'AT_CLUB' } });
    const second = await renew(caller, [caller.id], 'AT_CLUB');
    expect((await overview(caller)).owed).toEqual({
      renewalId: second.id,
      amountPiastres: 150_000,
    });
    const received = ({ id }: Renewal, by = admin) => by.post(`admin/renewals/${id}/received`);
    await received(second, caller).expect(403);
    // The newer order replaced this one.
    await received(first).expect(404);
    await received(second).expect(204);
    await received(second).expect(404);
    expect(await get(caller, second)).toMatchObject({
      completed: true,
      payment: { status: 'SUCCEEDED' },
    });
    expect((await overview(caller)).owed).toBeNull();
  });

  it('takes no money at the desk for a person who is already renewed', async () => {
    const [caller, other] = [await member(), await member()];
    await paid(caller.id, '2026-12-01', '2027-11-30');
    await link(other.id, caller.id, 'SISTER');
    const desk = await renew(caller, [caller.id], 'AT_CLUB');
    await settle(await renew(other, [caller.id]));
    await admin.post(`admin/renewals/${desk.id}/received`).expect(409);
    const payment = await prisma.payment.findFirstOrThrow({ where: { renewalId: desk.id } });
    expect(payment.status).toBe('PENDING');
    expect(await prisma.refund.count({ where: { paymentId: payment.id } })).toBe(0);
  });

  it('refuses strangers, wrong plans and other people’s orders', async () => {
    const [caller, stranger] = [await member(), await member()];
    const send = (memberId: string, plan: string) =>
      caller.post('renewals').send({ items: [{ memberId, planId: plan }], method: 'CARD' });
    await send(stranger.id, planId).expect(404);
    const main = await prisma.membershipPlan.findFirstOrThrow({
      where: { clubId, memberType: 'MAIN' },
    });
    await send(caller.id, main.id).expect(404);
    const twice = { memberId: caller.id, planId };
    await caller
      .post('renewals')
      .send({ items: [twice, twice], method: 'CARD' })
      .expect(400);
    const renewal = await renew(caller, [caller.id]);
    await stranger.get(`renewals/${renewal.id}`).expect(404);
    await stranger.post(`renewals/${renewal.id}/pay`).send({ method: 'CARD' }).expect(404);
  });

  it('comes back to the renewal after the payment page', async () => {
    const renewal = await renew(await member(), [
      (await prisma.member.findFirstOrThrow({ orderBy: { id: 'desc' } })).id,
    ]);
    const { headers } = await request(app)
      .get('/api/v1/payments/return')
      .query({ to: 'web', renewal: renewal.id })
      .expect(303);
    expect(headers.get('location')).toBe(
      `https://app.test/membership/checkout?renewal=${renewal.id}`,
    );
  });
});

describe('becoming a main member', () => {
  const pdf = Buffer.from('%PDF-1.7 a certificate');
  const state = (caller: Caller) => caller.read('membership/switch', membershipSwitchSchema);
  const start = async (caller: Caller, type: DocumentType) =>
    documentUploadSchema.parse(
      (
        await caller
          .post('membership/switch/documents')
          .send({ type, fileName: `${type}.pdf`, contentType: 'application/pdf' })
          .expect(201)
      ).body,
    );
  const put = (key: string, content: Uint8Array, size = content.length) => {
    files.files.set(key, { size, contentType: 'application/pdf' });
    files.contents.set(key, content);
  };
  const finish = (caller: Caller, id: string) =>
    caller.post(`membership/switch/documents/${id}/uploaded`);
  async function attach(caller: Caller, type: DocumentType, content: Uint8Array = pdf) {
    const { id, target } = await start(caller, type);
    put(target.key, content);
    return { id, key: target.key, answer: await finish(caller, id) };
  }
  async function submitted() {
    const caller = await member();
    for (const type of documentTypes) await attach(caller, type);
    const { body } = await caller.post('membership/switch').expect(200);
    const { request: sent } = membershipSwitchSchema.parse(body);
    const row = await prisma.membershipSwitchRequest.findFirstOrThrow({
      where: { memberId: caller.id },
    });
    return { caller, sent, id: row.id };
  }

  it('is closed below 21 and for main members', async () => {
    const send = { type: 'BIRTH_CERTIFICATE', fileName: 'a.pdf', contentType: 'application/pdf' };
    const young = await member({ birthDate: new Date('2005-12-06') });
    expect((await state(young)).canSwitch).toBe(false);
    const refused = await young.post('membership/switch/documents').send(send).expect(403);
    expect(refused.body.code).toBe('NOT_ELIGIBLE_AGE');
    await young.post('membership/switch').expect(403);
    // 21 today.
    const justOldEnough = await member({ birthDate: new Date('2005-12-05') });
    expect((await state(justOldEnough)).canSwitch).toBe(true);
    const main = await member({ type: 'MAIN' });
    await main.post('membership/switch/documents').send(send).expect(409);
  });

  it('accepts only safe files of the right kind', async () => {
    const caller = await member();
    await caller
      .post('membership/switch/documents')
      .send({
        type: 'BIRTH_CERTIFICATE',
        fileName: 'a.exe',
        contentType: 'application/x-msdownload',
      })
      .expect(400);
    const bad = [
      Buffer.from('<script>'),
      Buffer.from('%PDF-1.7 X5O!EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'),
    ];
    for (const content of bad) {
      const { answer, key } = await attach(caller, 'BIRTH_CERTIFICATE', content);
      expect(answer.status).toBe(422);
      expect(answer.body.code).toBe('FILE_INVALID');
      expect(files.files.has(key)).toBe(false);
    }
    const huge = await start(caller, 'BIRTH_CERTIFICATE');
    put(huge.target.key, pdf, maxDocumentBytes + 1);
    await finish(caller, huge.id).expect(422);
    await finish(caller, (await start(caller, 'BIRTH_CERTIFICATE')).id).expect(422);
    expect((await state(caller)).documents).toEqual([]);
  });

  it('keeps attached files, replaces them, and needs all eight', async () => {
    const caller = await member();
    const first = await attach(caller, 'BIRTH_CERTIFICATE');
    const second = await attach(caller, 'BIRTH_CERTIFICATE');
    expect(files.files.has(first.key)).toBe(false);
    expect((await state(caller)).documents).toEqual([
      {
        id: second.id,
        type: 'BIRTH_CERTIFICATE',
        fileName: 'BIRTH_CERTIFICATE.pdf',
        sizeBytes: 22,
      },
    ]);
    const { body } = await caller.post('membership/switch').expect(400);
    expect(Object.keys(body.fields)).toHaveLength(7);
    // Another member can't finish or use this upload.
    await finish(await member(), (await start(caller, 'BACHELOR_DEGREE')).id).expect(404);

    await app.get(SwitchService).removeOldDrafts(new Date(Date.now() + 31 * 24 * 60 * 60_000));
    expect((await state(caller)).documents).toEqual([]);
    expect(files.files.has(second.key)).toBe(false);
  });

  it('sends eight documents, and approval changes the member type', async () => {
    const { caller, sent, id } = await submitted();
    expect(sent).toMatchObject({ status: 'PENDING', documents: 8 });
    expect(sent?.reference).toMatch(/^MSW-2612-\d{4}$/);
    const again = await caller.post('membership/switch').expect(200);
    expect(again.body.request.reference).toBe(sent?.reference);

    const queue = await admin.read('admin/switch-requests', switchReviewPageSchema);
    expect(queue.items.some((item) => item.id === id)).toBe(true);
    const detail = await admin.read(`admin/switch-requests/${id}`, switchReviewDetailSchema);
    expect(detail.files).toHaveLength(8);
    await caller.get(`admin/switch-requests/${id}`).expect(403);

    await admin.post(`admin/switch-requests/${id}/review`).send({ approve: true }).expect(200);
    await admin.post(`admin/switch-requests/${id}/review`).send({ approve: true }).expect(409);
    expect(await caller.read('membership', membershipOverviewSchema)).toMatchObject({
      type: 'MAIN',
      memberNo: caller.membershipNo,
      switchRequest: { status: 'APPROVED' },
    });
    expect(await notices(caller)).toEqual(['You are now a main member', 'Request submitted']);
  });

  it('gives each request its own number, and a refusal its reason', async () => {
    const [one, two] = [await submitted(), await submitted()];
    expect(one.sent?.reference).not.toBe(two.sent?.reference);
    const refuse = { approve: false, note: 'The degree is not readable' };
    await admin.post(`admin/switch-requests/${one.id}/review`).send(refuse).expect(200);
    expect(await state(one.caller)).toMatchObject({
      type: 'AFFILIATE',
      canSwitch: true,
      documents: [],
      request: { status: 'REJECTED', note: refuse.note },
    });
  });

  it('removes the papers when the account is gone', async () => {
    const { caller, id } = await submitted();
    const keys = (await prisma.document.findMany({ where: { ownerId: caller.id } })).map(
      ({ fileKey }) => fileKey,
    );
    await caller.post('members/me/delete').send({ password }).expect(204);
    const row = await prisma.membershipSwitchRequest.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe('CANCELLED');
    await app.get(AccountService).anonymiseDue(new Date(Date.now() + 31 * 24 * 60 * 60_000));
    expect(await prisma.document.count({ where: { ownerId: caller.id } })).toBe(0);
    expect(keys.some((key) => files.files.has(key))).toBe(false);
  });
});
