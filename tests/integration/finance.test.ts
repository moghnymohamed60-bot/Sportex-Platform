import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { createPrismaClient } from '@/server/db/client';
import { adminReportsSchema, financeSchema, zonedToUtc } from '@/shared';
import { type Caller, loginAs, startApp, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let clubId: string;
let admin: Caller;
const read = (query = '') => admin.read(`admin/finance${query}`, financeSchema);

beforeAll(async () => {
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findFirstOrThrow({ where: { slug: 'gezira' } })).id;
  ({ app } = startApp({ DEMO_NOW: '2026-12-06T09:41:00+02:00' }));
  admin = await loginAs(app, 'admin@gezira.club', password);
}, 60_000);
afterAll(async () => {
  await app?.close();
  await prisma.$disconnect();
});

it('opens to the admins only', async () => {
  for (const email of ['haya.tanany@example.com', 'ahmed.samir@coach.gezira.club']) {
    await (await loginAs(app, email, password)).get('admin/finance').expect(403);
  }
});

it('adds up, by stream, line, method and month', async () => {
  for (const query of ['', '?by=quarter&at=2026-Q3', '?by=year&at=2025']) {
    const page = await read(query);
    const { total, streams, held, methods } = page;
    const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);
    for (const key of ['earned', 'previous', 'lastYear', 'year', 'gross', 'refunds'] as const) {
      expect(sum(streams.map((row) => row.total[key]))).toBe(total[key]);
      for (const { total: own, lines } of streams)
        expect(sum(lines.map(({ figures }) => figures[key]))).toBe(own[key]);
    }
    expect(sum(methods.map(({ gross }) => gross))).toBe(total.gross);
    expect(sum(methods.map(({ payments }) => payments))).toBe(total.payments);
    for (const row of [held, ...streams.map((stream) => stream.held)])
      expect(row.opening + row.received - row.earned).toBe(row.closing);
    expect(total.earned).toBeGreaterThan(0);
  }
});

it('carries unearned revenue on and agrees with the months and the raw payments', async () => {
  const [october, november, quarter, year] = await Promise.all([
    read('?by=month&at=2026-10'),
    read('?by=month&at=2026-11'),
    read('?by=quarter&at=2026-Q3'),
    read('?by=year&at=2025'),
  ]);
  expect(november.held.opening).toBe(october.held.closing);
  expect(october.held.opening).toBe(quarter.held.closing);
  expect(november.total.previous).toBe(october.total.earned);
  const ofQuarter = quarter.trend.slice(-3).reduce((all, { earned }) => all + earned, 0);
  expect(quarter.total.earned).toBe(ofQuarter);
  expect(year.trend.reduce((all, { earned }) => all + earned, 0)).toBe(year.total.earned);

  const inside = { gte: zonedToUtc('2025-01-01', '00:00'), lt: zonedToUtc('2026-01-01', '00:00') };
  const paid = await prisma.payment.aggregate({
    where: { clubId, status: 'SUCCEEDED', paidAt: inside },
    _sum: { amountPiastres: true },
  });
  expect(year.total.gross).toBe(paid._sum.amountPiastres);
});

it('leaves out failed refunds, open payments and other clubs', async () => {
  const before = await read();
  const other = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
  const member = await prisma.member.findFirstOrThrow({ where: { clubId } });
  const payment = (data: object) =>
    prisma.payment.create({
      data: {
        clubId,
        memberId: member.id,
        purpose: 'GYM',
        description: 'Gym subscription',
        amountPiastres: 70_000,
        method: 'CARD',
        provider: 'mock',
        idempotencyKey: randomUUID(),
        status: 'SUCCEEDED',
        paidAt: zonedToUtc('2026-12-03', '12:00'),
        ...data,
      },
    });
  await payment({ clubId: other.id });
  await payment({ status: 'PENDING', method: 'AT_CLUB', provider: 'club', paidAt: null });
  const { id } = await payment({});
  const refund = { clubId, paymentId: id, createdAt: zonedToUtc('2026-12-04', '12:00') };
  await prisma.refund.create({ data: { ...refund, amountPiastres: 70_000, status: 'FAILED' } });
  await prisma.refund.create({ data: { ...refund, amountPiastres: 20_000, status: 'PENDING' } });
  const after = await read();
  expect(after.total.gross - before.total.gross).toBe(70_000);
  expect(after.total.refunds - before.total.refunds).toBe(20_000);
  expect(after.total.earned - before.total.earned).toBe(50_000);
  expect(after.open.atClub.count).toBe(before.open.atClub.count + 1);
  expect(after.open.refunds.piastres).toBe(before.open.refunds.piastres + 20_000);
});

it('gives the club activity by month, quarter and year', async () => {
  const activity = (query: string) => admin.read(`admin/reports?${query}`, adminReportsSchema);
  const [quarter, year, now] = await Promise.all([
    activity('by=quarter&at=2026-Q2'),
    activity('by=year&at=2025'),
    activity('by=month'),
  ]);
  expect(quarter).toMatchObject({
    from: '2026-04-01',
    to: '2026-06-30',
    before: { from: '2026-01-01', to: '2026-03-31' },
  });
  expect(now).toMatchObject({ from: '2026-12-01', to: '2026-12-06' });
  const games = year.preview.bookings?.reduce((all, { bookings }) => all + bookings, 0);
  expect(games).toBe(
    await prisma.booking.count({
      where: {
        clubId,
        status: 'CONFIRMED',
        startsAt: { gte: zonedToUtc('2025-01-01', '00:00'), lt: zonedToUtc('2026-01-01', '00:00') },
      },
    }),
  );
  expect(quarter.preview.trips?.length).toBeGreaterThan(0);
  expect(quarter.preview.sports?.length).toBeGreaterThan(5);
});
