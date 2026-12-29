import {
  addDays,
  adminCourtSchema,
  adminCourtsSchema,
  adminOverviewSchema,
  adminPlanSchema,
  adminTripSchema,
  adminTripsSchema,
  announcementPageSchema,
  deskRenewalsSchema,
  gateEntriesSchema,
  notificationPageSchema,
  postedNewsSchema,
  tripBookingSchema,
  tripListSchema,
  visitorSchema,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { MockPaymentProvider } from '@/server/payments/mock.provider';
import { createPrismaClient } from '@/server/db/client';
import { type Caller, loginAs, startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
const today = '2026-12-05';
let started: Awaited<ReturnType<typeof startApp>>;
let app: TestApp;
let clubId: string;
let passwordHash: string;
let admin: Caller;
let gate: Caller;
let outsider: Caller;

const notices = async (caller: Caller) =>
  (await caller.read('notifications', notificationPageSchema)).items;

async function person(role: 'MEMBER' | 'ADMIN' = 'MEMBER', club = clubId) {
  const email = `${randomUUID()}@example.com`;
  const user = await prisma.user.create({
    data: { clubId: club, email, role, status: 'ACTIVE', passwordHash },
  });
  const membershipNo = email.slice(0, 18);
  if (role === 'ADMIN') return { membershipNo, ...(await loginAs(app, email, password)) };
  const { id } = await prisma.member.create({
    data: {
      clubId: club,
      userId: user.id,
      membershipNo,
      fullName: 'Test Member',
      type: 'MAIN',
      gender: 'FEMALE',
      birthDate: new Date('1990-04-02'),
      memberSince: new Date('2024-09-01'),
    },
  });
  const plan = await prisma.membershipPlan.findFirstOrThrow({ where: { clubId: club } });
  await prisma.membership.create({
    data: {
      clubId: club,
      memberId: id,
      planId: plan.id,
      startsOn: new Date('2026-01-01'),
      endsOn: new Date('2026-12-31'),
      status: 'ACTIVE',
    },
  });
  return { membershipNo, ...(await loginAs(app, email, password)) };
}

const court = (change: object = {}) => ({
  name: `Court ${randomUUID().slice(0, 8)}`,
  sport: 'Padel',
  surface: 'Glass court',
  players: 4,
  pricePiastres: 400_00,
  depositPiastres: 100_00,
  opensHour: 10,
  closesHour: 22,
  isActive: true,
  ...change,
});
const trip = (change: object = {}) => ({
  title: `Trip ${randomUUID().slice(0, 8)}`,
  city: 'Aswan',
  summary: 'Two days on the Nile.',
  startDay: '2026-12-20',
  startTime: '07:00',
  endDay: '2026-12-21',
  endTime: '20:00',
  meetingPoint: 'Club main gate',
  included: ['Lunch'],
  pricePiastres: 900_00,
  capacity: 3,
  open: true,
  ...change,
});
const addTrip = async (change: object = {}) =>
  adminTripSchema.parse((await admin.post('admin/trips').send(trip(change)).expect(201)).body);

async function booked(caller: { membershipNo: string } & Caller, tripId: string, paid = true) {
  const { body } = await caller
    .post(`trips/${tripId}/bookings`)
    .set('Idempotency-Key', randomUUID())
    .send({ passengers: [caller.membershipNo], method: 'CARD' })
    .expect(201);
  if (paid) {
    const payment = await prisma.payment.findFirstOrThrow({ where: { tripBookingId: body.id } });
    const signed = app.get(MockPaymentProvider).result(payment);
    await request(app)
      .post('/api/v1/payments/webhook/mock')
      .query(signed.query)
      .send(signed.body)
      .expect(200);
  }
  return body.id as string;
}

beforeAll(async () => {
  passwordHash = await hash(password);
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findFirstOrThrow({ where: { slug: 'gezira' } })).id;
  started = startApp({ DEMO_NOW: `${today}T09:41:00+02:00` });
  app = started.app;
  admin = await loginAs(app, 'admin@gezira.club', password);
  gate = await loginAs(app, 'gate@gezira.club', password);
  const other = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
  outsider = await person('ADMIN', other.id);
}, 60_000);
afterAll(async () => {
  await app?.close();
  await prisma.$disconnect();
});

it('opens only to the admins of the club', async () => {
  const member = await person();
  for (const caller of [member, gate]) {
    for (const page of ['overview', 'renewals', 'courts', 'plans', 'trips']) {
      await caller.get(`admin/${page}`).expect(403);
    }
    await caller.post('admin/announcements').send({}).expect(403);
  }
  await member.get('gate/entries').expect(403);
  expect((await outsider.read('admin/courts', adminCourtsSchema)).items).toEqual([]);
  const { id } = await prisma.court.findFirstOrThrow({ where: { clubId } });
  await outsider.put(`admin/courts/${id}`).send(court()).expect(404);
  const theirs = await addTrip();
  await outsider.put(`admin/trips/${theirs.id}`).send(trip()).expect(404);
  await outsider.post(`admin/trips/${theirs.id}/cancel`).expect(404);
  const plan = await prisma.membershipPlan.findFirstOrThrow({ where: { clubId } });
  await outsider
    .put(`admin/plans/${plan.id}`)
    .send({ name: 'Mine', memberType: 'MAIN', months: 12, pricePiastres: 1, isActive: true })
    .expect(404);
  const news = await prisma.announcement.findFirstOrThrow({ where: { clubId } });
  await outsider.delete(`admin/announcements/${news.id}`).expect(404);
});

it('counts what waits and lists the oldest first', async () => {
  const before = await admin.read('admin/overview', adminOverviewSchema);
  expect(before.admin.staffNo).toBe('ADM-1001');
  expect(before.today.length).toBeGreaterThan(0);
  const member = await person();
  await member
    .post('visitors')
    .send({ name: 'Mona Adel', birthDate: '1999-02-03', visitDate: '2026-12-10' })
    .expect(201);
  const after = await admin.read('admin/overview', adminOverviewSchema);
  expect(after.activeMembers).toBe(before.activeMembers + 1);
  expect(after.waiting.VISITOR).toBe(before.waiting.VISITOR + 1);
  const times = after.requests.map(({ at }) => at);
  expect(times).toEqual([...times].sort());
});

it('lists the renewals that wait for money at the desk', async () => {
  const member = await person();
  const { id: memberId } = await prisma.member.findFirstOrThrow({
    where: { membershipNo: member.membershipNo },
  });
  const plan = await prisma.membershipPlan.findFirstOrThrow({ where: { clubId } });
  const renewal = await prisma.renewal.create({
    data: {
      clubId,
      memberId,
      amountPiastres: 500_00,
      memberships: {
        create: {
          clubId,
          memberId,
          planId: plan.id,
          startsOn: new Date('2027-01-01'),
          endsOn: new Date('2027-12-31'),
          status: 'PENDING_PAYMENT',
        },
      },
      payments: {
        create: {
          clubId,
          memberId,
          purpose: 'RENEWAL',
          description: 'Renewal',
          amountPiastres: 500_00,
          method: 'AT_CLUB',
          provider: 'club',
          idempotencyKey: randomUUID(),
        },
      },
    },
  });
  const mine = async () =>
    (await admin.read('admin/renewals', deskRenewalsSchema)).items.find(
      ({ id }) => id === renewal.id,
    );
  expect(await mine()).toMatchObject({
    memberNo: member.membershipNo,
    amountPiastres: 500_00,
    people: [{ plan: plan.name, endsOn: '2026-12-31' }],
  });
  await admin.post(`admin/renewals/${renewal.id}/received`).expect(204);
  expect(await mine()).toBeUndefined();
});

describe('courts and plans', () => {
  it('adds and changes a court, which members then see', async () => {
    const member = await person();
    const input = court();
    const { body } = await admin.post('admin/courts').send(input).expect(201);
    const { id } = adminCourtSchema.parse(body);
    expect(body).toMatchObject({ ...input, upcoming: 0 });
    const names = async () => JSON.stringify((await member.get('courts').expect(200)).body);
    expect(await names()).toContain(input.name);
    await admin.post('admin/courts').send(input).expect(409);
    await admin
      .post('admin/courts')
      .send(court({ opensHour: 20, closesHour: 9 }))
      .expect(400);
    await admin
      .post('admin/courts')
      .send(court({ depositPiastres: 500_00 }))
      .expect(400);
    const { body: changed } = await admin
      .put(`admin/courts/${id}`)
      .send({ ...input, closesHour: 24, isActive: false })
      .expect(200);
    expect(changed).toMatchObject({ closesHour: 24, isActive: false });
    expect(await prisma.courtOpeningHour.count({ where: { courtId: id } })).toBe(7);
    expect(await names()).not.toContain(input.name);
  });

  it('keeps the length and the type of a plan that people have', async () => {
    const input = {
      name: 'Summer pass',
      memberType: 'MAIN',
      months: 3,
      pricePiastres: 900_00,
      isActive: true,
    };
    const { body } = await admin.post('admin/plans').send(input).expect(201);
    const { id } = adminPlanSchema.parse(body);
    await admin
      .put(`admin/plans/${id}`)
      .send({ ...input, months: 4 })
      .expect(200);
    const used = await prisma.membershipPlan.findFirstOrThrow({
      where: { clubId, memberships: { some: {} } },
    });
    const { name, memberType, months, isActive } = used;
    const same = { name, memberType, months, isActive, pricePiastres: 123_00 };
    await admin
      .put(`admin/plans/${used.id}`)
      .send({ ...same, months: months + 1 })
      .expect(409);
    await admin.put(`admin/plans/${used.id}`).send(same).expect(200);
  });
});

describe('trips', () => {
  it('shows an open trip to members and hides a draft', async () => {
    const member = await person();
    const listed = async () =>
      (await member.read('trips', tripListSchema)).items.map(({ id }) => id);
    const draft = await addTrip({ open: false });
    expect(draft).toMatchObject({ status: 'DRAFT', startsAt: '2026-12-20T05:00:00.000Z' });
    expect(await listed()).not.toContain(draft.id);
    await admin.put(`admin/trips/${draft.id}`).send(trip()).expect(200);
    expect(await listed()).toContain(draft.id);
    await admin
      .post('admin/trips')
      .send(trip({ startDay: '2026-12-01' }))
      .expect(400);
    await admin
      .post('admin/trips')
      .send(trip({ endDay: '2026-12-19' }))
      .expect(400);
  });

  it('protects seats that were taken, and tells people about a new time', async () => {
    const [first, second] = [await person(), await person()];
    const { id, title } = await addTrip();
    await booked(first, id);
    await booked(second, id);
    const save = (change: object) =>
      admin.put(`admin/trips/${id}`).send(trip({ title, ...change }));
    await save({ capacity: 1 }).expect(409);
    await save({ open: false }).expect(409);
    await save({ capacity: 2 }).expect(200);
    expect((await notices(first))[0]?.title).toBe('Trip booking confirmed');
    await save({ capacity: 2, startTime: '08:00' }).expect(200);
    expect((await notices(first))[0]?.title).toBe('Your trip has a new time');
  });

  it('gives everybody all their money back when the club cancels, however late', async () => {
    const [paid, unpaid] = [await person(), await person()];
    const { id } = await addTrip({ startDay: '2026-12-06', endDay: '2026-12-06' });
    const booking = await booked(paid, id);
    const held = await booked(unpaid, id, false);
    const { body } = await admin.post(`admin/trips/${id}/cancel`).expect(200);
    expect(adminTripSchema.parse(body)).toMatchObject({ status: 'CANCELLED', taken: 0 });
    expect(await paid.read(`trip-bookings/${booking}`, tripBookingSchema)).toMatchObject({
      status: 'CANCELLED',
      refund: { amountPiastres: 900_00, status: 'SUCCEEDED' },
    });
    expect((await unpaid.read(`trip-bookings/${held}`, tripBookingSchema)).status).toBe(
      'CANCELLED',
    );
    expect((await notices(paid))[0]).toMatchObject({ title: 'The club cancelled your trip' });
    await admin.post(`admin/trips/${id}/cancel`).expect(200);
    expect(await prisma.refund.count({ where: { payment: { tripBookingId: booking } } })).toBe(1);
    await admin.put(`admin/trips/${id}`).send(trip()).expect(409);
    const { items } = await admin.read('admin/trips', adminTripsSchema);
    expect(items.find((one) => one.id === id)?.status).toBe('CANCELLED');
  });
});

it('posts news to every member, without a badge for those who turned news off', async () => {
  const [wants, quiet] = [await person(), await person()];
  await prisma.user.updateMany({
    where: { member: { membershipNo: quiet.membershipNo } },
    data: { notifyNews: false },
  });
  const input = {
    title: 'Swimming gala',
    body: 'Join us at the pool. '.repeat(10),
    eventDay: addDays(today, 3),
    eventTime: '17:00',
    eventPlace: 'Olympic pool',
  };
  await admin
    .post('admin/announcements')
    .send({ ...input, eventTime: undefined })
    .expect(400);
  const { body } = await admin.post('admin/announcements').send(input).expect(201);
  const { news, told } = postedNewsSchema.parse(body);
  expect(news.eventAt).toBe('2026-12-08T15:00:00.000Z');
  expect(told).toBe(
    await prisma.user.count({ where: { clubId, role: 'MEMBER', status: 'ACTIVE' } }),
  );
  for (const caller of [wants, quiet]) {
    expect((await notices(caller))[0]).toMatchObject({
      type: 'ANNOUNCEMENT',
      title: 'Swimming gala',
      deepLink: `/news/${news.id}`,
    });
  }
  expect((await notices(wants))[0]?.read).toBe(false);
  expect((await notices(quiet))[0]?.read).toBe(true);
  const listed = async () =>
    (await wants.read('announcements', announcementPageSchema)).items.map(({ id }) => id);
  expect(await listed()).toContain(news.id);
  await admin.delete(`admin/announcements/${news.id}`).expect(204);
  expect(await listed()).not.toContain(news.id);
  await admin.delete(`admin/announcements/${news.id}`).expect(404);
});

it('keeps a pass valid after somebody else was turned away with it', async () => {
  const member = await person();
  const invited = await member
    .post('visitors')
    .send({ name: 'Karim Adel', birthDate: '1999-02-03', visitDate: '2026-12-06' })
    .expect(201);
  await admin.post(`admin/visitors/${invited.body.id}/review`).send({ approve: true }).expect(200);
  const { pass } = await member.read(`visitors/${invited.body.id}`, visitorSchema);
  await gate.post('gate/passes/deny').send({ code: pass?.code, reason: '' }).expect(400);
  await gate.post('gate/passes/deny').send({ code: 'SPX-NOPE', reason: 'Wrong' }).expect(404);
  await outsider.post('gate/passes/deny').send({ code: pass?.code, reason: 'Wrong' }).expect(404);
  await gate
    .post('gate/passes/deny')
    .send({ code: pass?.code, reason: 'The ID did not match' })
    .expect(204);
  const { items } = await gate.read('gate/entries', gateEntriesSchema);
  expect(items[0]).toMatchObject({
    visitor: 'Karim Adel',
    host: 'Test Member',
    admitted: false,
    reason: 'The ID did not match',
  });
  expect((await member.read(`visitors/${invited.body.id}`, visitorSchema)).status).toBe('APPROVED');
  expect((await outsider.read('gate/entries', gateEntriesSchema)).items).toEqual([]);
});
