import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { createPrismaClient } from '@/server/db/client';
import {
  doctorDeskSchema,
  injuryReportPageSchema,
  medicalCaseSchema,
  planSuggestionSchema,
  adminEquipmentSchema,
  coachAttendanceSchema,
  coachEquipmentSchema,
  coachMatchSchema,
  coachPlanSchema,
  coachSessionSchema,
  coachSquadSchema,
  notificationPageSchema,
  placesSchema,
  scheduleSchema,
  sessionAddedSchema,
} from '@/shared';
import { FakeStorage, request, startApp, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
const SUNDAY = new Date('2026-12-06T09:41:00+02:00');
let app: TestApp;
let clubId: string;
let teamId: string;
let coach: Caller;
let admin: Caller;
let haya: Caller;
let doctor: Caller;
let files: FakeStorage;

type Caller = Awaited<ReturnType<typeof login>>;
let lastIp = 0;
async function login(email: string) {
  const ip = `10.8.0.${++lastIp}`;
  const { cookie } = await request(app)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email, password })
    .expect(200);
  const send = (method: 'get' | 'post' | 'put' | 'delete') => (path: string) =>
    request(app)[method](`/api/v1/${path}`).set('X-Forwarded-For', ip).set('Cookie', cookie);
  return {
    get: send('get'),
    post: send('post'),
    put: send('put'),
    delete: send('delete'),
    read: async <T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> =>
      schema.parse((await send('get')(path).expect(200)).body),
  };
}
const latest = async (caller: Caller) =>
  (await caller.read('notifications', notificationPageSchema)).items[0];

beforeAll(async () => {
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findFirstOrThrow({ where: { slug: 'gezira' } })).id;
  ({ app, files } = startApp({ DEMO_NOW: SUNDAY.toISOString() }));
  coach = await login('ahmed.samir@coach.gezira.club');
  admin = await login('admin@gezira.club');
  doctor = await login('nour.hassan@doctor.gezira.club');
  haya = await login('haya.tanany@example.com');
  teamId = (await coach.read('coach/plan', coachPlanSchema)).team?.id ?? '';
}, 60_000);
afterAll(async () => {
  await app?.close();
  await prisma.$disconnect();
});

const hall = (name: string) => prisma.facility.findFirstOrThrow({ where: { clubId, name } });
const session = (change: object = {}) => ({
  teamId,
  type: 'COURT',
  title: 'Defence drills',
  day: '2026-12-16',
  from: '17:00',
  to: '18:30',
  drills: [{ name: 'Warm-up', minutes: 15 }, { name: 'Zone defence' }],
  note: 'Bring both kits',
  ...change,
});

describe('sessions and halls', () => {
  it('takes a hall, changes the session and gives the hall back', async () => {
    const [one, two] = [await hall('Indoor Hall 1'), await hall('Indoor Hall 2')];
    const added = sessionAddedSchema.parse(
      (
        await coach
          .post('coach/sessions')
          .send(session({ facilityId: one.id }))
          .expect(201)
      ).body,
    );
    const { id } = added.session;
    expect(added.session).toMatchObject({
      location: 'Indoor Hall 1',
      note: 'Bring both kits',
      drills: [{ name: 'Warm-up', sets: '15 min' }, { name: 'Zone defence' }],
    });

    const during = 'coach/places?day=2026-12-16&from=18:00&to=19:00';
    const stateOf = async (path: string, place: { id: string }) =>
      (await coach.read(path, placesSchema)).items.find((item) => item.id === place.id)?.state;
    expect(await stateOf(during, one)).toBe('BOOKED');
    expect(await stateOf(during, two)).toBe('FREE');
    expect(await stateOf(`${during}&except=${id}`, one)).toBe('FREE');

    // Another team can't take the hall at that time.
    const other = (await coach.read('coach/plan', coachPlanSchema)).teams[1];
    const blocked = await coach
      .post('coach/sessions')
      .send(session({ teamId: other?.id, facilityId: one.id, from: '18:00', to: '19:00' }))
      .expect(409);
    expect(blocked.body).toMatchObject({ fields: { facilityId: expect.any(String) } });

    await coach
      .put(`coach/sessions/${id}`)
      .send(session({ facilityId: two.id, title: 'Zone defence', from: '17:30' }))
      .expect(200);
    expect(await stateOf(during, one)).toBe('FREE');
    expect((await latest(haya))?.title).toContain('Changed');
    expect(await coach.read(`coach/sessions/${id}`, coachSessionSchema)).toMatchObject({
      open: true,
      facilityId: two.id,
      session: { title: 'Zone defence', startsAt: '2026-12-16T15:30:00.000Z' },
    });

    await coach.delete(`coach/sessions/${id}`).expect(200);
    expect((await latest(haya))?.title).toBe('Cancelled: Zone defence');
    const { days } = await haya.read('schedule?day=2026-12-16', scheduleSchema);
    expect(days.find(({ day }) => day === '2026-12-16')?.sessions).toEqual([]);
    expect(await stateOf(during, two)).toBe('FREE');
  });

  it('keeps a hall that is being repaired closed', async () => {
    const pool = await hall('Olympic pool');
    const { id: createdById } = await prisma.user.findFirstOrThrow({
      where: { clubId, role: 'ADMIN' },
    });
    await prisma.maintenanceWindow.create({
      data: {
        clubId,
        facilityId: pool.id,
        createdById,
        startsAt: new Date('2026-12-17T14:00:00Z'),
        endsAt: new Date('2026-12-17T18:00:00Z'),
        details: 'New filters',
      },
    });
    await coach
      .post('coach/sessions')
      .send(session({ day: '2026-12-17', facilityId: pool.id }))
      .expect(409);
  });

  it('does not change a session that began, or one of nobody’s team', async () => {
    const today = await prisma.session.findFirstOrThrow({
      where: { clubId, teamId, startsAt: { lt: SUNDAY }, type: 'COURT', deletedAt: null },
      orderBy: { startsAt: 'desc' },
    });
    await coach
      .put(`coach/sessions/${today.id}`)
      .send(session({ location: 'Garden' }))
      .expect(409);
    await coach.delete(`coach/sessions/${today.id}`).expect(409);
    await coach.delete(`coach/sessions/${clubId}`).expect(404);
    await haya.delete(`coach/sessions/${today.id}`).expect(403);
  });
});

describe('squad', () => {
  it('adds up what the players did', async () => {
    const squad = await coach.read('coach/squad', coachSquadSchema);
    expect(squad).toMatchObject({ coach: 'Ahmed Samir', matches: 10, league: { position: 3 } });
    expect(squad.players).toHaveLength(20);
    expect(squad.averageRating).toBeGreaterThan(0);
    const [player] = squad.players.filter(({ name }) => name === 'Haya Tanany');
    const stats = await prisma.playerStat.aggregate({
      where: { playerId: player?.id, match: { status: 'PLAYED' } },
      _sum: { points: true, assists: true },
    });
    expect(player).toMatchObject({ points: stats._sum.points, assists: stats._sum.assists });
  });

  it('takes points and assists with the result', async () => {
    const match = await prisma.match.findFirstOrThrow({
      where: { clubId, teamId, status: 'PLAYED' },
      orderBy: { startsAt: 'desc' },
    });
    const { players } = await coach.read('coach/squad', coachSquadSchema);
    const [first, second] = players;
    await coach
      .put(`coach/matches/${match.id}/result`)
      .send({
        scoreFor: 70,
        scoreAgainst: 60,
        scorers: [
          { playerId: first?.id, points: 12, assists: 3 },
          { playerId: second?.id, points: 0, assists: 6 },
        ],
      })
      .expect(200);
    const saved = await coach.read(`coach/matches/${match.id}`, coachMatchSchema);
    expect(saved.scorers).toContainEqual({ playerId: first?.id, points: 12, assists: 3 });
    expect(saved.scorers).toContainEqual({ playerId: second?.id, points: 0, assists: 6 });
  });
});

describe('a mark against the medical hold', () => {
  it('needs a reason, is written down and reaches the doctor', async () => {
    const sheet = await coach.read('coach/attendance', coachAttendanceSchema);
    const held = sheet.players.find(({ excused }) => excused);
    const path = `coach/sessions/${sheet.session?.id}/attendance`;
    const marks = (extra: object) => ({
      marks: sheet.players.map(({ id }) => ({
        playerId: id,
        status: 'ATTENDED',
        ...(id === held?.id && extra),
      })),
    });
    const without = await coach.put(path).send(marks({})).expect(200);
    expect(without.body).toMatchObject({ excused: 1, attended: 19 });
    const reason = 'The doctor agreed to light shooting';
    const saved = await coach.put(path).send(marks({ reason })).expect(200);
    expect(saved.body).toMatchObject({ excused: 0, attended: 20 });
    expect(
      await prisma.auditLog.findMany({ where: { clubId, action: 'MEDICAL_EXCUSE_OVERRIDDEN' } }),
    ).toEqual([expect.objectContaining({ detail: expect.objectContaining({ reason }) })]);
    const doctor = await login('nour.hassan@doctor.gezira.club');
    expect((await latest(doctor))?.body).toContain(reason);
    // Saving the list again keeps the mark and tells nobody twice.
    await coach.put(path).send(marks({})).expect(200);
    const after = await coach.read('coach/attendance', coachAttendanceSchema);
    expect(after.players.find(({ id }) => id === held?.id)?.mark).toBe('ATTENDED');
    expect(await prisma.auditLog.count({ where: { action: 'MEDICAL_EXCUSE_OVERRIDDEN' } })).toBe(1);
  });
});

describe('equipment', () => {
  const store = () => admin.read('admin/equipment', adminEquipmentSchema);
  const mine = () => coach.read('coach/equipment', coachEquipmentSchema);
  const ask = async (name: string, quantity: number) => {
    const item = (await mine()).items.find((entry) => entry.name === name);
    await coach
      .post('coach/equipment/requests')
      .send({ itemId: item?.id, quantity, neededOn: '2026-12-10', priority: 'URGENT' })
      .expect(201);
    const [request] = (await mine()).requests;
    return request?.id ?? '';
  };
  const itemNamed = async (name: string) => (await store()).items.find((i) => i.name === name);

  it('goes from the coach to the store and back', async () => {
    const before = await itemNamed('Nets');
    const id = await ask('Nets', 3);
    expect((await latest(admin))?.title).toBe('Urgent equipment request');
    await coach.post(`admin/equipment/requests/${id}/confirm`).expect(403);
    await admin.post(`admin/equipment/requests/${id}/confirm`).expect(200);
    expect((await itemNamed('Nets'))?.inUse).toBe((before?.inUse ?? 0) + 3);
    expect((await latest(coach))?.title).toBe('Equipment confirmed');
    await admin.post(`admin/equipment/requests/${id}/confirm`).expect(409);
    await coach.post(`coach/equipment/requests/${id}/cancel`).expect(409);
  });

  it('orders what is missing', async () => {
    const id = await ask('Portable goals', 9);
    await admin.post(`admin/equipment/requests/${id}/confirm`).expect(409);
    await admin.post(`admin/equipment/requests/${id}/order`).send({ quantity: 2 }).expect(400);
    await admin.post(`admin/equipment/requests/${id}/order`).send({ quantity: 6 }).expect(200);
    const row = (await store()).requests.find((entry) => entry.id === id);
    expect(row).toMatchObject({ status: 'ORDERED', order: { reference: 'PO-2026-0001' } });
    await admin.post(`admin/equipment/requests/${id}/receive`).expect(200);
    expect(await itemNamed('Portable goals')).toMatchObject({ total: 12, inUse: 11, low: true });
  });

  it('says no with a reason, and lets a coach take a request back', async () => {
    const id = await ask('First-aid kits', 2);
    await coach
      .post('coach/equipment/requests')
      .send({
        itemId: (await mine()).requests[0]?.itemId,
        quantity: 1,
        neededOn: '2026-12-10',
      })
      .expect(409);
    await admin.post(`admin/equipment/requests/${id}/reject`).send({ reason: '' }).expect(400);
    await admin
      .post(`admin/equipment/requests/${id}/reject`)
      .send({ reason: 'Each hall has one' })
      .expect(200);
    expect((await mine()).requests[0]).toMatchObject({
      status: 'REJECTED',
      reviewNote: 'Each hall has one',
    });
    const again = await ask('First-aid kits', 1);
    await coach.post(`coach/equipment/requests/${again}/cancel`).expect(200);
    expect((await mine()).requests[0]?.status).toBe('CANCELLED');
  });

  it('keeps names apart and counts possible', async () => {
    const item = { name: 'Nets', total: 5, inUse: 1, lowLevel: 1 };
    await admin.post('admin/equipment/items').send(item).expect(409);
    await admin
      .post('admin/equipment/items')
      .send({ ...item, name: 'Ladders', inUse: 6 })
      .expect(400);
    await admin
      .post('admin/equipment/items')
      .send({ ...item, name: 'Ladders' })
      .expect(201);
  });
});

describe('medical files, advice and reports', () => {
  const zeinaCase = async () => {
    const { queue } = await doctor.read('doctor/desk', doctorDeskSchema);
    const item = queue.find(({ player }) => player.name === 'Zeina Mahmoud');
    return item?.caseId
      ? doctor.read(`doctor/cases/${item.caseId}`, medicalCaseSchema)
      : medicalCaseSchema.parse(
          (await doctor.post(`doctor/reports/${item?.reportId}/case`).expect(200)).body,
        );
  };
  const send = async (caseId: string, content: string) => {
    const { body } = await doctor
      .post(`doctor/cases/${caseId}/files`)
      .send({ fileName: 'ankle-xray.pdf', contentType: 'application/pdf' })
      .expect(201);
    const { key } = body.target;
    const bytes = Buffer.from(content);
    files.files.set(key, { size: bytes.length, contentType: 'application/pdf' });
    files.contents.set(key, bytes);
    return { id: body.id as string, key: key as string };
  };

  it('keeps a checked file with the case, and nobody else gets near it', async () => {
    const { id } = await zeinaCase();
    const bad = await send(id, 'not a pdf');
    await doctor.post(`doctor/files/${bad.id}/uploaded`).expect(422);
    expect(files.files.has(bad.key)).toBe(false);

    const good = await send(id, '%PDF-1.7 scan');
    expect((await zeinaCase()).files).toEqual([]);
    await doctor.post(`doctor/files/${good.id}/uploaded`).expect(200);
    expect((await zeinaCase()).files).toMatchObject([
      { id: good.id, fileName: 'ankle-xray.pdf', by: 'Dr. Nour Hassan' },
    ]);
    for (const other of [coach, admin, haya]) {
      await other.delete(`doctor/files/${good.id}`).expect(403);
      await other.get(`doctor/cases/${id}/suggestion`).expect(403);
      await other.get('doctor/injury-summary').expect(403);
    }
    await doctor.delete(`doctor/files/${good.id}`).expect(204);
    expect(files.files.has(good.key)).toBe(false);
    expect((await zeinaCase()).files).toEqual([]);
  });

  it('suggests a plan that stays a draft until the doctor sends it', async () => {
    const { id } = await zeinaCase();
    const { plan, points } = await doctor.read(
      `doctor/cases/${id}/suggestion`,
      planSuggestionSchema,
    );
    expect(plan.title).toBe('Your right ankle recovery plan');
    expect(points.returnOn).toBe(plan.returnOn);
    const before = await zeinaCase();
    await doctor.put(`doctor/cases/${id}/plan`).send(plan).expect(200);
    const after = await zeinaCase();
    expect(after.draft?.title).toBe(plan.title);
    expect(after.plan).toEqual(before.plan);
    expect(after.clearance).toEqual(before.clearance);
  });

  it('sends totals to the office, without names', async () => {
    const page = await doctor.read('doctor/injury-summary', injuryReportPageSchema);
    expect([page.from, page.to]).toEqual(['2026-09-01', '2026-12-06']);
    const under16 = page.rows.find(({ team }) => team === 'Basketball U16');
    expect(under16).toMatchObject({ availability: 95 });
    expect(under16?.injuries).toBe((under16?.open ?? 0) + (under16?.recovered ?? 0));
    await doctor
      .post('doctor/injury-summary')
      .send({ from: '2026-12-06', to: '2026-12-01' })
      .expect(400);
    const { body } = await doctor
      .post('doctor/injury-summary')
      .send({ from: page.from, to: page.to })
      .expect(201);
    const kept = await prisma.report.findUniqueOrThrow({ where: { id: body.id } });
    expect(JSON.stringify(kept.figures)).not.toMatch(/Zeina|sprain/i);
    expect(await latest(admin)).toMatchObject({ deepLink: `/admin/reports/${body.id}` });
    expect((await doctor.read('doctor/injury-summary', injuryReportPageSchema)).sent).toHaveLength(
      1,
    );
  });
});
