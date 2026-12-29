import {
  notificationPageSchema,
  passengerSchema,
  paymentPageSchema,
  tripBookingSchema,
  tripDetailsSchema,
  tripListSchema,
  tripRefundable,
  type TripBooking,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { Clock } from '@/server/clock';
import { MockPaymentProvider } from '@/server/payments/mock.provider';
import { createPrismaClient } from '@/server/db/client';
import { TripsService } from '@/server/trips/trips.service';
import { startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let provider: MockPaymentProvider;
let clubId: string;
let passwordHash: string;

type Caller = Awaited<ReturnType<typeof member>>;
let lastNo = 0;
async function member(change: { clubId?: string; fullName?: string } = {}) {
  const no = ++lastNo;
  const email = `${randomUUID()}@example.com`;
  const club = change.clubId ?? clubId;
  const user = await prisma.user.create({
    data: { clubId: club, email, role: 'MEMBER', status: 'ACTIVE', passwordHash },
  });
  const row = await prisma.member.create({
    data: {
      clubId: club,
      userId: user.id,
      membershipNo: `T${no}`,
      fullName: `Traveller Number${no}`,
      email,
      phone: '01000000000',
      type: 'MAIN',
      gender: 'FEMALE',
      birthDate: new Date('1990-04-02'),
      memberSince: new Date('2024-09-01'),
      ...change,
    },
  });
  const ip = `10.9.0.${no}`;
  const server = app;
  const { cookie } = await request(server)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email, password })
    .expect(200);
  const send =
    (method: 'get' | 'post') =>
    (path: string, key: string = randomUUID()) =>
      request(server)
        [method](`/api/v1/${path}`)
        .set('X-Forwarded-For', ip)
        .set('Idempotency-Key', key)
        .set('Cookie', cookie);
  return {
    no: row.membershipNo,
    id: row.id,
    fullName: row.fullName,
    get: send('get'),
    post: send('post'),
    read: async <T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> =>
      schema.parse((await send('get')(path).expect(200)).body),
  };
}

const newTrip = (change: object = {}) =>
  prisma.trip.create({
    data: {
      clubId,
      title: `Trip ${randomUUID()}`,
      city: 'Alexandria',
      summary: 'Sea',
      included: ['Lunch'],
      gallery: [],
      meetingPoint: 'Club main gate',
      startsAt: new Date('2026-12-12T07:00:00+02:00'),
      endsAt: new Date('2026-12-12T21:30:00+02:00'),
      pricePiastres: 45000,
      capacity: 3,
      ...change,
    },
  });
const order = (caller: Caller, tripId: string, passengers: string[], key?: string) =>
  caller.post(`trips/${tripId}/bookings`, key).send({ passengers, method: 'CARD' });
const book = async (caller: Caller, tripId: string, passengers = [caller.no], key?: string) =>
  tripBookingSchema.parse((await order(caller, tripId, passengers, key).expect(201)).body);
async function settle({ id }: { id: string }, failure?: 'CARD_INVALID') {
  const payment = await prisma.payment.findFirstOrThrow({
    where: { tripBookingId: id },
    orderBy: { id: 'desc' },
  });
  const signed = provider.result(payment, failure);
  await request(app)
    .post('/api/v1/payments/webhook/mock')
    .query(signed.query)
    .send(signed.body)
    .expect(200);
}
const get = (caller: Caller, { id }: { id: string }) =>
  caller.read(`trip-bookings/${id}`, tripBookingSchema);
const look = (caller: Caller, id: string) => caller.read(`trips/${id}`, tripDetailsSchema);
const cancel = async (caller: Caller, { id }: TripBooking) =>
  tripBookingSchema.parse((await caller.post(`trip-bookings/${id}/cancel`).expect(200)).body);
const expire = async ({ id }: TripBooking) => {
  await prisma.tripBooking.update({ where: { id }, data: { holdExpiresAt: new Date(0) } });
  await app.get(TripsService).releaseExpired();
};
const notices = async (caller: Caller) =>
  (await caller.read('notifications', notificationPageSchema)).items;

beforeAll(async () => {
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findUniqueOrThrow({ where: { slug: 'gezira' } })).id;
  passwordHash = await hash(password);
  ({ app } = startApp({ DEMO_NOW: '2026-12-05T09:41:00+02:00' }));
  provider = app.get(MockPaymentProvider);
}, 60_000);
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

it('returns the price until 48 hours before departure', () => {
  const startsAt = new Date('2026-12-12T05:00:00Z');
  expect(tripRefundable({ startsAt, now: new Date('2026-12-10T05:00:00Z') })).toBe(true);
  expect(tripRefundable({ startsAt, now: new Date('2026-12-10T05:00:01Z') })).toBe(false);
});

it('lists the trips of the club that are still ahead, soonest first', async () => {
  const caller = await member();
  const { items } = await caller.read('trips', tripListSchema);
  const seeded = items.filter(({ title }) => !title.startsWith('Trip '));
  expect(seeded.map(({ city, seatsLeft }) => [city, seatsLeft])).toEqual([
    ['Luxor', 3],
    ['Alexandria', 12],
    ['Ain Sokhna', 20],
    ['Fayoum', 15],
    ['Hurghada', 8],
    ['Siwa', 10],
  ]);
  const hidden = [
    await newTrip({ status: 'DRAFT' }),
    await newTrip({ status: 'CANCELLED' }),
    await newTrip({ startsAt: new Date('2026-12-05T07:00:00+02:00') }),
  ];
  const now = (await caller.read('trips', tripListSchema)).items.map(({ id }) => id);
  for (const { id } of hidden) {
    expect(now).not.toContain(id);
    await order(caller, id, [caller.no]).expect(404);
  }
});

it('books for two people and confirms only after the payment', async () => {
  const [caller, friend] = [await member(), await member()];
  const trip = await newTrip();
  const found = passengerSchema.parse(
    (await caller.post(`trips/${trip.id}/passengers`).send({ number: friend.no }).expect(200)).body,
  );
  // Enough to check the number, without giving away a stranger's full name.
  expect(found).toEqual({ memberNo: friend.no, name: 'Traveller N.' });

  const held = await book(caller, trip.id, [caller.no, friend.no]);
  expect(held).toMatchObject({ status: 'PENDING_PAYMENT', totalPiastres: 90000 });
  expect(held.reference).toMatch(/^TRP-1212-\d{4}$/);
  expect(held.payment?.checkoutUrl).toBeTruthy();
  expect(await look(caller, trip.id)).toMatchObject({ seatsLeft: 1, going: false });
  expect(await notices(friend)).toHaveLength(0);

  await settle(held, 'CARD_INVALID');
  expect(await get(caller, held)).toMatchObject({
    status: 'PENDING_PAYMENT',
    payment: { status: 'FAILED', failure: 'CARD_INVALID' },
  });
  await caller.post(`trip-bookings/${held.id}/pay`).send({ method: 'WALLET' }).expect(201);
  await settle(held);
  expect(await get(caller, held)).toMatchObject({
    status: 'CONFIRMED',
    refundPiastres: 90000,
    passengers: [{ name: caller.fullName }, { name: 'Traveller N.' }],
  });
  expect(await look(caller, trip.id)).toMatchObject({
    seatsLeft: 1,
    bookingId: held.id,
    going: true,
    seated: [caller.no],
  });
  expect(await look(friend, trip.id)).toMatchObject({ bookingId: null, going: true });
  expect((await notices(caller))[0]).toMatchObject({
    title: 'Trip booking confirmed',
    deepLink: `/trips/booking/${held.id}`,
  });
  expect((await notices(friend))[0]).toMatchObject({
    title: `${caller.fullName} booked you a trip`,
    deepLink: `/trips/${trip.id}`,
  });
  expect((await caller.read('payments', paymentPageSchema)).items[0]).toMatchObject({
    purpose: 'TRIP',
    amountPiastres: 90000,
    tripBookingId: held.id,
  });

  // Nobody gets a second seat.
  await order(caller, trip.id, [caller.no]).expect(409);
  await order(friend, trip.id, [friend.no]).expect(409);
  await caller.post(`trips/${trip.id}/passengers`).send({ number: friend.no }).expect(409);
});

it('never sells more seats than there are', async () => {
  const people = await Promise.all([1, 2, 3, 4, 5].map(() => member()));
  const trip = await newTrip();
  const answers = await Promise.all(people.map((one) => order(one, trip.id, [one.no])));
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 201, 201, 409, 409]);
  expect(answers.find(({ status }) => status === 409)?.body.code).toBe('TRIP_FULL');
  const references = answers.filter(({ status }) => status === 201).map((a) => a.body.reference);
  expect(new Set(references).size).toBe(3);
});

it('gives the same booking for the same key', async () => {
  const caller = await member();
  const trip = await newTrip();
  const key = randomUUID();
  const both = await Promise.all([
    book(caller, trip.id, [caller.no], key),
    book(caller, trip.id, [caller.no], key),
  ]);
  const again = await book(caller, trip.id, [caller.no], key);
  for (const one of both) expect(one.id).toBe(again.id);
  expect(again.status).toBe('PENDING_PAYMENT');
  expect(await prisma.tripBooking.count({ where: { tripId: trip.id } })).toBe(1);
});

it('frees seats that are not paid, and takes late money only when seats are free', async () => {
  const [caller, other] = [await member(), await member()];
  const trip = await newTrip({ capacity: 1 });
  const held = await book(caller, trip.id);
  await order(other, trip.id, [other.no]).expect(409);
  await expire(held);
  expect(await get(caller, held)).toMatchObject({ status: 'EXPIRED', canCancel: false });

  const second = await book(other, trip.id);
  await settle(held);
  expect(await get(caller, held)).toMatchObject({
    status: 'EXPIRED',
    refund: { amountPiastres: 45000, status: 'SUCCEEDED' },
  });

  await expire(second);
  await settle(second);
  expect(await get(other, second)).toMatchObject({ status: 'CONFIRMED', refund: null });
  expect(await look(other, trip.id)).toMatchObject({ seatsLeft: 0, going: true });
});

it('starts a new try instead of blocking the member with an old one', async () => {
  const caller = await member();
  const trip = await newTrip({ capacity: 1 });
  const first = await book(caller, trip.id);
  // The unpaid seat is the member's own, so the form still offers it.
  expect((await look(caller, trip.id)).seated).toEqual([]);
  const second = await book(caller, trip.id);
  expect(second.id).not.toBe(first.id);
  expect((await get(caller, first)).status).toBe('EXPIRED');
});

it('returns the money of an early cancellation, and none of a late one', async () => {
  const [caller, friend] = [await member(), await member()];
  const trip = await newTrip();
  const early = await book(caller, trip.id, [caller.no, friend.no]);
  await settle(early);
  expect(await cancel(caller, early)).toMatchObject({
    status: 'CANCELLED',
    refund: { amountPiastres: 90000, status: 'SUCCEEDED' },
    passengers: [{ memberNo: caller.no }, { memberNo: friend.no }],
  });
  expect((await notices(friend))[0]?.title).toBe(`${caller.fullName} cancelled your trip`);
  expect(await look(friend, trip.id)).toMatchObject({ seatsLeft: 3, going: false });
  expect((await cancel(caller, early)).status).toBe('CANCELLED');

  const soon = await newTrip({ startsAt: new Date('2026-12-07T09:00:00+02:00') });
  const late = await book(caller, soon.id);
  await settle(late);
  expect((await get(caller, late)).refundPiastres).toBe(0);
  expect(await cancel(caller, late)).toMatchObject({ status: 'CANCELLED', refund: null });

  const gone = await book(caller, trip.id);
  await settle(gone);
  vi.spyOn(app.get(Clock), 'now').mockImplementation(() => new Date('2026-12-12T08:00:00+02:00'));
  await caller.post(`trip-bookings/${gone.id}/cancel`).expect(409);
});

it('refuses unknown passengers and keeps members and clubs apart', async () => {
  const [caller, other] = [await member(), await member()];
  const trip = await newTrip();
  const { body } = await order(caller, trip.id, [caller.no, 'nobody']).expect(404);
  expect(body.fields).toEqual({ passengers: 'nobody' });
  await order(caller, trip.id, []).expect(400);

  const held = await book(caller, trip.id);
  await other.get(`trip-bookings/${held.id}`).expect(404);
  await other.post(`trip-bookings/${held.id}/cancel`).expect(404);
  await other.post(`trip-bookings/${held.id}/pay`).send({ method: 'CARD' }).expect(404);

  const club = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
  const stranger = await member({ clubId: club.id });
  expect((await stranger.read('trips', tripListSchema)).items).toEqual([]);
  await stranger.get(`trips/${trip.id}`).expect(404);
  await order(stranger, trip.id, [stranger.no]).expect(404);
  await caller.post(`trips/${trip.id}/passengers`).send({ number: stranger.no }).expect(404);
});

it('gives the seats back when an account closes', async () => {
  const caller = await member();
  const trip = await newTrip();
  const booking = await book(caller, trip.id);
  await settle(booking);
  await caller.post('members/me/delete').send({ password }).expect(204);
  expect(await prisma.tripBooking.findUniqueOrThrow({ where: { id: booking.id } })).toMatchObject({
    status: 'CANCELLED',
  });
});

it('sends the person back to the trip after paying', async () => {
  const id = randomUUID();
  const { headers } = await request(app)
    .get(`/api/v1/payments/return?to=web&trip=${id}`)
    .expect(303);
  expect(headers.get('location')).toBe(`https://app.test/trips/checkout?trip=${id}`);
});
