import {
  bookingSchema,
  courtListSchema,
  courtTimesSchema,
  notificationPageSchema,
  paymentPageSchema,
  paymentSummarySchema,
  type Booking,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { BookingsService } from '@/server/bookings/bookings.service';
import { MockPaymentProvider } from '@/server/payments/mock.provider';
import { createPrismaClient } from '@/server/db/client';
import { startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let provider: MockPaymentProvider;
let clubId: string;
let courtId: string;
let passwordHash: string;

type Caller = Awaited<ReturnType<typeof login>>;
let lastIp = 0;
async function login(email: string) {
  const ip = `10.3.0.${++lastIp}`;
  const server = app;
  const { cookie } = await request(server)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email, password })
    .expect(200);
  const send =
    (method: 'get' | 'post' | 'put' | 'delete') =>
    (path: string, key: string = randomUUID()) =>
      request(server)
        [method](`/api/v1/${path}`)
        .set('X-Forwarded-For', ip)
        .set('Idempotency-Key', key)
        .set('Cookie', cookie);
  return {
    get: send('get'),
    post: send('post'),
    put: send('put'),
    delete: send('delete'),
    read: async <T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> =>
      schema.parse((await send('get')(path).expect(200)).body),
  };
}

let lastNo = 0;
async function member(club = clubId) {
  const email = `${randomUUID()}@example.com`;
  const user = await prisma.user.create({
    data: { clubId: club, email, role: 'MEMBER', status: 'ACTIVE', passwordHash },
  });
  await prisma.member.create({
    data: {
      clubId: club,
      userId: user.id,
      membershipNo: `B${++lastNo}`,
      fullName: `Player ${lastNo}`,
      email,
      phone: '01000000000',
      type: 'AFFILIATE',
      gender: 'FEMALE',
      birthDate: new Date('1998-10-02'),
      memberSince: new Date('2024-09-01'),
    },
  });
  return login(email);
}

/** Free hours on the last bookable days, so tests don't meet each other. */
let nextHour = 0;
const hour = () => {
  const index = nextHour++;
  return new Date(Date.UTC(2026, 11, 8 + Math.floor(index / 8), 13 + (index % 8))).toISOString();
};
const order = (hours: string[], change: object = {}) => ({
  courtId,
  hours,
  method: 'CARD',
  openSpots: 0,
  ...change,
});
const book = async (caller: Caller, hours: string[], change: object = {}, key?: string) =>
  bookingSchema.parse(
    (await caller.post('bookings', key).send(order(hours, change)).expect(201)).body,
  );

const paymentOf = (booking: { id: string }) =>
  prisma.payment.findFirstOrThrow({ where: { bookingId: booking.id }, orderBy: { id: 'desc' } });
const webhook = (body: object, query: Record<string, unknown>) =>
  request(app)
    .post('/api/v1/payments/webhook/mock')
    .set('X-Forwarded-For', '10.4.0.1')
    .query(query)
    .send(body);
async function settle(booking: { id: string }, failure?: 'CARD_INVALID' | 'PAYMENT_FAILED') {
  const signed = provider.result(await paymentOf(booking), failure);
  await webhook(signed.body, signed.query).expect(200);
  return signed;
}
const get = (caller: Caller, { id }: Booking) => caller.read(`bookings/${id}`, bookingSchema);
const expireHold = ({ id }: Booking) =>
  prisma.booking.update({ where: { id }, data: { holdExpiresAt: new Date(0) } });

beforeAll(async () => {
  await seedDemo(prisma, password);
  const started = startApp({ DEMO_NOW: '2026-12-05T09:41:00+02:00' });
  app = started.app;
  provider = app.get(MockPaymentProvider);
  passwordHash = await hash(password);
  clubId = (await prisma.club.findUniqueOrThrow({ where: { slug: 'gezira' } })).id;
  const court = await prisma.court.create({
    data: {
      clubId,
      name: 'Test court',
      sport: 'Padel',
      surface: 'Glass',
      players: 4,
      pricePiastres: 40000,
      depositPiastres: 10000,
      courtOpeningHours: {
        create: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          clubId,
          weekday,
          opensHour: 15,
          closesHour: 23,
        })),
      },
    },
  });
  courtId = court.id;
}, 60_000);

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

it('lists the courts and shows a week of open hours', async () => {
  const caller = await member();
  const { courts } = await caller.read('courts', courtListSchema);
  expect(courts.length).toBeGreaterThan(2);
  expect(courts.find(({ id }) => id === courtId)).toMatchObject({
    players: 4,
    pricePiastres: 40000,
    depositPiastres: 10000,
  });
  const { days } = await caller.read(`courts/${courtId}/times`, courtTimesSchema);
  expect(days.map(({ day }) => day)).toEqual(
    [5, 6, 7, 8, 9, 10, 11].map((day) => `2026-12-${String(day).padStart(2, '0')}`),
  );
  expect(days[0]?.slots[0]?.startsAt).toBe('2026-12-05T13:00:00.000Z');
});

it('confirms a booking only after the provider says that it was paid', async () => {
  const caller = await member();
  const hours = [hour(), hour()];
  const booking = await book(caller, hours);
  expect(booking).toMatchObject({
    status: 'PENDING_PAYMENT',
    hours,
    pricePiastres: 80000,
    depositPiastres: 20000,
    payment: { status: 'PENDING', method: 'CARD' },
  });
  const taken = await caller.read(`courts/${courtId}/times`, courtTimesSchema);
  const slots = taken.days.flatMap((day) => day.slots);
  expect(slots.filter(({ startsAt }) => hours.includes(startsAt)).map(({ free }) => free)).toEqual([
    false,
    false,
  ]);

  const signed = await settle(booking);
  expect(await get(caller, booking)).toMatchObject({
    status: 'CONFIRMED',
    payment: { status: 'SUCCEEDED', checkoutUrl: null },
    canCancel: true,
    refundPiastres: 20000,
  });
  // The provider repeats a message until it is sure that we have it.
  await webhook(signed.body, signed.query).expect(200);
  const { items } = await caller.read('notifications', notificationPageSchema);
  expect(items.map(({ title, deepLink }) => [title, deepLink])).toEqual([
    ['Booking confirmed', `/bookings/${booking.id}`],
  ]);

  const page = await caller.read('payments', paymentPageSchema);
  expect(page.items).toMatchObject([{ purpose: 'BOOKING', amountPiastres: 20000 }]);
  const summary = await caller.read('payments/summary', paymentSummarySchema);
  expect(summary.months.at(-1)).toEqual({ month: '2026-12', totalPiastres: 20000 });
  expect(summary.due).toMatchObject([{ bookingId: booking.id, amountPiastres: 60000 }]);
});

it('gives one hour to only one of two members who ask at the same moment', async () => {
  const callers = [await member(), await member(), await member()];
  const [first, second, third] = [hour(), hour(), hour()] as [string, string, string];
  const answers = await Promise.all([
    callers[0]?.post('bookings').send(order([first, second])),
    callers[1]?.post('bookings').send(order([third, second])),
    callers[2]?.post('bookings').send(order([second])),
  ]);
  expect(answers.map((answer) => answer?.status).sort()).toEqual([201, 409, 409]);
  expect(answers.find((answer) => answer?.status === 409)?.body.code).toBe('SLOT_TAKEN');
  expect(await prisma.bookingSlot.count({ where: { courtId, startsAt: second } })).toBe(1);
});

it('answers a repeated request with the same booking', async () => {
  const caller = await member();
  const key = randomUUID();
  const hours = [hour()];
  const answers = await Promise.all([1, 2].map(() => book(caller, hours, {}, key)));
  answers.push(await book(caller, hours, {}, key));
  expect(new Set(answers.map(({ id }) => id)).size).toBe(1);
  expect(await prisma.payment.count({ where: { bookingId: answers[0]?.id as string } })).toBe(1);
  await caller
    .post('bookings', 'no-uuid')
    .send(order([hour()]))
    .expect(400);
});

it('refuses closed, past and mixed hours and too many open places', async () => {
  const caller = await member();
  const free = hour();
  for (const change of [
    { hours: ['2026-12-10T05:00:00.000Z'] },
    { hours: ['2026-12-04T15:00:00.000Z'] },
    { hours: ['2026-12-20T15:00:00.000Z'] },
    { hours: [free, new Date(Date.parse(free) + 24 * 3_600_000).toISOString()] },
    { hours: [] },
    { hours: [free], openSpots: 4 },
    { hours: [free], method: 'AT_CLUB' },
  ]) {
    await caller.post('bookings').send(order([], change)).expect(400);
  }
});

it('lets the member try again after a failed payment, while the court is held', async () => {
  const caller = await member();
  const booking = await book(caller, [hour()]);
  await settle(booking, 'CARD_INVALID');
  expect(await get(caller, booking)).toMatchObject({
    status: 'PENDING_PAYMENT',
    payment: { status: 'FAILED', failure: 'CARD_INVALID', checkoutUrl: null },
  });
  const again = { method: 'WALLET' };
  const key = randomUUID();
  await caller.post(`bookings/${booking.id}/pay`, key).send(again).expect(201);
  await caller.post(`bookings/${booking.id}/pay`, key).send(again).expect(201);
  expect(await prisma.payment.count({ where: { bookingId: booking.id } })).toBe(2);
  await settle(booking);
  expect(await get(caller, booking)).toMatchObject({
    status: 'CONFIRMED',
    payment: { status: 'SUCCEEDED', method: 'WALLET' },
  });
});

it('refuses payment messages that are forged or do not match', async () => {
  const caller = await member();
  const booking = await book(caller, [hour()]);
  const payment = await paymentOf(booking);
  const good = provider.result(payment);
  await webhook(good.body, { hmac: 'wrong' }).expect(403);
  await webhook({ ...good.body, amountPiastres: 1 }, good.query).expect(403);
  const less = provider.result({ ...payment, amountPiastres: 100 });
  await webhook(less.body, less.query).expect(200);
  await request(app).post('/api/v1/payments/webhook/paymob').send({}).expect(404);
  expect((await get(caller, booking)).status).toBe('PENDING_PAYMENT');
});

it('frees an unpaid court, and still accepts or returns late money', async () => {
  const [late, other] = [await member(), await member()];
  const kept = await book(late, [hour()]);
  await expireHold(kept);
  expect((await get(late, kept)).status).toBe('EXPIRED');
  await late.post(`bookings/${kept.id}/pay`).send({ method: 'CARD' }).expect(409);
  await settle(kept);
  expect((await get(late, kept)).status).toBe('CONFIRMED');

  const slot = hour();
  const lost = await book(late, [slot]);
  await expireHold(lost);
  await book(other, [slot]);
  await settle(lost);
  expect(await get(late, lost)).toMatchObject({
    status: 'EXPIRED',
    refund: { amountPiastres: 10000, status: 'SUCCEEDED' },
  });
});

it('returns the second of two payments for one booking', async () => {
  const caller = await member();
  const booking = await book(caller, [hour()]);
  const first = provider.result(await paymentOf(booking));
  await caller.post(`bookings/${booking.id}/pay`).send({ method: 'CARD' }).expect(201);
  await settle(booking);
  await webhook(first.body, first.query).expect(200);
  expect(await prisma.refund.count({ where: { payment: { bookingId: booking.id } } })).toBe(1);
  const found = await get(caller, booking);
  expect(found).toMatchObject({ status: 'CONFIRMED', refundPiastres: 10000 });
  await caller.post(`bookings/${booking.id}/cancel`).expect(200);
  expect(await prisma.refund.count({ where: { payment: { bookingId: booking.id } } })).toBe(2);
});

it('holds only one unpaid court for a member', async () => {
  const caller = await member();
  const first = await book(caller, [hour()]);
  await book(caller, [hour()]);
  expect((await get(caller, first)).status).toBe('EXPIRED');
});

it('refunds a cancelled booking by the policy and frees the court', async () => {
  const caller = await member();
  const slot = hour();
  const booking = await book(caller, [slot]);
  await settle(booking);
  const refund = vi.spyOn(provider, 'refund').mockRejectedValueOnce(new Error('Bank is away'));
  const answer = await caller.post(`bookings/${booking.id}/cancel`).expect(200);
  expect(answer.body).toMatchObject({
    status: 'CANCELLED',
    canCancel: false,
    refund: { amountPiastres: 10000, status: 'PENDING' },
  });
  await caller.post(`bookings/${booking.id}/cancel`).expect(200);
  expect(refund).toHaveBeenCalledTimes(1);
  refund.mockRestore();
  expect((await caller.read('payments', paymentPageSchema)).items[0]?.refundedPiastres).toBe(10000);
  expect((await caller.read('payments/summary', paymentSummarySchema)).count).toBe(0);
  await book(await member(), [slot]);

  // Today at 16:00 is less than 24 hours away, and the deposit was paid an hour ago.
  const today = await book(caller, ['2026-12-05T14:00:00.000Z']);
  await settle(today);
  await prisma.payment.updateMany({
    where: { bookingId: today.id },
    data: { paidAt: new Date('2026-12-05T06:30:00Z') },
  });
  expect((await get(caller, today)).refundPiastres).toBe(0);
  const late = await caller.post(`bookings/${today.id}/cancel`).expect(200);
  expect(late.body).toMatchObject({ status: 'CANCELLED', refund: null });
});

it('keeps bookings private to their member and club', async () => {
  const [caller, other] = [await member(), await member()];
  const elsewhere = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
  const stranger = await member(elsewhere.id);
  const booking = await book(caller, [hour()]);
  for (const someone of [other, stranger]) {
    await someone.get(`bookings/${booking.id}`).expect(404);
    await someone.post(`bookings/${booking.id}/cancel`).expect(404);
    await someone.post(`bookings/${booking.id}/pay`).send({ method: 'CARD' }).expect(404);
  }
  await stranger.get(`courts/${courtId}/times`).expect(404);
  await stranger
    .post('bookings')
    .send(order([hour()]))
    .expect(404);
  const coach = await login('ahmed.samir@coach.gezira.club');
  await coach.get('courts').expect(403);
  await coach.get('payments').expect(403);
});

it('lets other members take the open places', async () => {
  const [host, first, second] = [await member(), await member(), await member()];
  const booking = await book(host, [hour()], { openSpots: 1 });
  await first.put(`bookings/${booking.id}/players/me`).expect(404);
  await settle(booking);
  const game = async (caller: Caller) =>
    (await caller.read('courts', courtListSchema)).openGames.find(
      ({ bookingId }) => bookingId === booking.id,
    );
  expect(await game(first)).toMatchObject({ spotsLeft: 1, mine: false, joined: false });
  await host.put(`bookings/${booking.id}/players/me`).expect(409);
  const answers = await Promise.all(
    [first, second].map((caller) => caller.put(`bookings/${booking.id}/players/me`)),
  );
  expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
  const [joined, late] = answers[0]?.status === 204 ? [first, second] : [second, first];
  expect(await game(joined)).toMatchObject({ spotsLeft: 0, joined: true });
  expect(await game(late)).toBeUndefined();
  expect((await get(host, booking)).joined).toHaveLength(1);
  const titles = async (caller: Caller) =>
    (await caller.read('notifications', notificationPageSchema)).items.map(({ title }) => title);
  expect(await titles(host)).toContain('A player joined your game');

  await joined.delete(`bookings/${booking.id}/players/me`).expect(204);
  await late.put(`bookings/${booking.id}/players/me`).expect(204);
  await host.post(`bookings/${booking.id}/cancel`).expect(200);
  expect(await titles(late)).toEqual(['Booking cancelled']);
});

it('takes a demo payment on its own page and sends the member back', async () => {
  const caller = await member();
  const booking = await book(caller, [hour()]);
  const url = new URL(booking.payment?.checkoutUrl as string);
  expect(url.pathname).toMatch(/^\/demo-payment\//);
  const id = url.pathname.split('/').at(-1);
  const pay = (fields: object, key = url.searchParams.get('key')) =>
    request(app).post(`/api/v1/payments/demo/${id}?key=${key}`).send(fields);
  await pay({ action: 'pay' }, 'wrong').expect(404);
  const card = { action: 'pay', number: '4242 4242 4242 4242', expiry: '12/30', cvc: '123' };
  await pay({ ...card, number: '1' }).expect(200);
  expect((await get(caller, booking)).payment?.failure).toBe('CARD_INVALID');
  const { body } = await pay(card).expect(200);
  expect((await get(caller, booking)).status).toBe('CONFIRMED');
  const last = await request(app).get(body.next).expect(303);
  expect(last.headers.get('location')).toBe(`https://app.test/book/checkout?booking=${booking.id}`);
});

it('releases unpaid courts on its own', async () => {
  const caller = await member();
  const slot = hour();
  await expireHold(await book(caller, [slot]));
  await app.get(BookingsService).releaseExpired();
  expect(await prisma.bookingSlot.count({ where: { courtId, startsAt: slot } })).toBe(0);
});

it('shows the demo member the figures of the design', async () => {
  const haya = await login('haya.tanany@example.com');
  const summary = await haya.read('payments/summary', paymentSummarySchema);
  expect(summary.months.map(({ totalPiastres }) => totalPiastres / 100)).toEqual([
    1150, 1050, 1800, 1500,
  ]);
  expect(summary.count).toBe(8);
  const first = paymentPageSchema.parse((await haya.get('payments?limit=5').expect(200)).body);
  const rest = await haya.read(`payments?limit=5&cursor=${first.next}`, paymentPageSchema);
  expect([first.items.length, rest.items.length, rest.next]).toEqual([5, 3, null]);
});
