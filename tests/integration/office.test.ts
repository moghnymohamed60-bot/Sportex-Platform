import {
  adjustPageSchema,
  adminFacilitiesSchema,
  adminOverviewSchema,
  adminReportSchema,
  adminReportsSchema,
  adminTeamPageSchema,
  adminTeamsSchema,
  adminWeekSchema,
  bookingSchema,
  coachSeasonSchema,
  courtTimesSchema,
  notificationPageSchema,
  scheduleSchema,
  seasonPageSchema,
  zonedToUtc,
} from '@/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { createPrismaClient } from '@/server/db/client';
import { type Caller, loginAs, startApp, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let clubId: string;
let admin: Caller;
let coach: Caller;
let doctor: Caller;
let haya: Caller;

const latest = async (caller: Caller) =>
  (await caller.read('notifications', notificationPageSchema)).items[0];
const teamId = async (sport: string, name: string) =>
  (
    await prisma.team.findFirstOrThrow({
      where: { clubId, name, sport: { slug: sport } },
      orderBy: { createdAt: 'desc' },
    })
  ).id;
const placeId = async (name: string) =>
  (await prisma.facility.findFirstOrThrow({ where: { clubId, name } })).id;

beforeAll(async () => {
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findFirstOrThrow({ where: { slug: 'gezira' } })).id;
  ({ app } = startApp({ DEMO_NOW: '2026-12-06T09:41:00+02:00' }));
  admin = await loginAs(app, 'admin@gezira.club', password);
  coach = await loginAs(app, 'ahmed.samir@coach.gezira.club', password);
  doctor = await loginAs(app, 'nour.hassan@doctor.gezira.club', password);
  haya = await loginAs(app, 'haya.tanany@example.com', password);
}, 60_000);
afterAll(async () => {
  await app?.close();
  await prisma.$disconnect();
});

it('opens only to the admins of the club', async () => {
  const pages = ['teams', 'facilities', 'sessions', 'season', 'reports'];
  for (const caller of [coach, doctor, haya]) {
    for (const page of pages) await caller.get(`admin/${page}`).expect(403);
  }
  await admin.get('coach/season').expect(403);
});

describe('players and teams', () => {
  it('shows each team and moves a player to the next age group', async () => {
    const { teams } = await admin.read('admin/teams', adminTeamsSchema);
    const under14 = teams.find(({ name }) => name === 'Basketball U14');
    expect(under14).toMatchObject({ coach: { name: 'Ahmed Samir' }, players: 1, onHold: 1 });
    const page = await admin.read(`admin/teams/${under14?.id}`, adminTeamPageSchema);
    expect(page.next?.name).toBe('Basketball U16');
    const [adam] = page.players;
    expect(adam).toMatchObject({ name: 'Adam Sherif', memberNo: '204801', onHold: true });

    // Under 16 is a girls' team, so the server refuses what the form would allow.
    await admin.post(`admin/players/${adam?.id}/move`).send({ teamId: page.next?.id }).expect(409);
    const football = await teamId('football', 'Under 14');
    await admin.post(`admin/players/${adam?.id}/move`).send({ teamId: football }).expect(409);

    const under12 = await teamId('basketball', 'Under 12');
    await prisma.team.update({ where: { id: under12 }, data: { gender: 'MIXED' } });
    await admin.post(`admin/players/${adam?.id}/move`).send({ teamId: under12 }).expect(200);
    const there = await admin.read(`admin/teams/${under12}`, adminTeamPageSchema);
    expect(there.players.map(({ name }) => name)).toContain('Adam Sherif');
    await admin.post(`admin/players/${adam?.id}/move`).send({ teamId: under12 }).expect(404);
  });

  it('gives a team another coach and never fewer places than players', async () => {
    const id = await teamId('volleyball', 'Under 20');
    const { coaches } = await admin.read('admin/teams', adminTeamsSchema);
    const save = (body: object) => admin.put(`admin/teams/${id}`).send(body);
    await save({ coachId: coaches[0]?.id, capacity: 1 }).expect(409);
    await save({ coachId: randomUUID(), capacity: 20 }).expect(400);
    await save({ coachId: coaches[0]?.id, capacity: 20 }).expect(204);
    const { team } = await admin.read(`admin/teams/${id}`, adminTeamPageSchema);
    expect(team).toMatchObject({ coach: coaches[0], capacity: 20 });
    expect((await latest(coach))?.title).toBe('You have a new team');
  });
});

describe('bookings and maintenance', () => {
  const plan = (body: object) =>
    admin.post('admin/maintenance').send({
      day: '2026-12-09',
      from: '17:30',
      to: '19:00',
      details: 'Glass panels cleaned',
      ...body,
    });

  it('keeps members and work out of each other’s way', async () => {
    const hour = (time: string) => zonedToUtc('2026-12-09', time).toISOString();
    const page = await admin.read('admin/facilities', adminFacilitiesSchema);
    expect(page.bookings.length).toBeGreaterThanOrEqual(3);
    const booking = page.bookings.find(
      ({ court, startsAt }) => court === 'Padel Court 1' && startsAt === hour('17:00'),
    );
    const court = page.places.find(({ name }) => name === 'Padel Court 1');
    await plan({ placeId: court?.id }).expect(409);
    await plan({ placeId: court?.id, day: '2026-12-01' }).expect(400);
    await plan({ placeId: randomUUID() }).expect(400);

    await admin.post(`admin/bookings/${booking?.id}/seen`).expect(200);
    const seen = await admin.read('admin/facilities', adminFacilitiesSchema);
    expect(seen.bookings.find(({ id }) => id === booking?.id)?.reviewed).toBe(true);

    const cancel = (reason: string) =>
      admin.post(`admin/bookings/${booking?.id}/cancel`).send({ reason });
    await cancel('').expect(400);
    await cancel('The glass is broken.').expect(200);
    await cancel('The glass is broken.').expect(409);
    const refund = await prisma.refund.findFirstOrThrow({
      where: { payment: { bookingId: booking?.id } },
    });
    expect(refund.amountPiastres).toBe(booking?.depositPiastres);

    const free = async () =>
      (await haya.read(`courts/${court?.id}/times`, courtTimesSchema)).days
        .flatMap(({ slots }) => slots)
        .filter((slot) => slot.free)
        .map(({ startsAt }) => startsAt);
    const before = await free();
    expect(before).toContain(hour('17:00'));
    const { body } = await plan({ placeId: court?.id, from: '17:30', to: '18:00' }).expect(201);
    await plan({ placeId: court?.id, from: '17:45', to: '20:00' }).expect(409);
    // Only the hour with the work in it closes, not the one that starts when it ends.
    expect(await free()).toEqual(before.filter((at) => at !== hour('17:00')));
    const book = () =>
      haya
        .post('bookings')
        .set('Idempotency-Key', randomUUID())
        .send({ courtId: court?.id, hours: [hour('17:00')], openSpots: 0, method: 'CARD' });
    expect((await book().expect(409)).body.code).toBe('SLOT_TAKEN');
    await admin.delete(`admin/maintenance/${body.id}`).expect(204);
    bookingSchema.parse((await book().expect(201)).body);
    await admin.delete(`admin/maintenance/${body.id}`).expect(404);
  });

  it('does not close a hall while a team trains in it', async () => {
    const { sessions } = await admin.read('admin/sessions', adminWeekSchema);
    const next = sessions.find(
      ({ state, facilityId, type }) => state === 'UPCOMING' && facilityId && type !== 'MATCH',
    );
    const day = next?.startsAt.slice(0, 10);
    const all = { day, from: '10:00', to: '22:00', placeId: next?.facilityId };
    const { body } = await plan(all).expect(409);
    expect(body.message).toContain('A team trains in');
  });
});

describe('the week of the club', () => {
  it('shows attendance and results, and changes one session', async () => {
    const last = await admin.read('admin/sessions?day=2026-11-28', adminWeekSchema);
    expect(last.from).toBe('2026-11-28');
    expect(last.sessions.some(({ attendance }) => attendance)).toBe(true);
    const { sessions } = await admin.read('admin/sessions', adminWeekSchema);
    const next = sessions.find(({ state, type }) => state === 'UPCOMING' && type === 'COURT');
    const id = next?.id as string;
    const page = await admin.read(`admin/sessions/${id}`, adjustPageSchema);
    expect(page.session.weekly).toBe(false);

    const gym = await placeId('Club gym');
    const change = { day: '2026-12-10', from: '08:00', to: '09:00', facilityId: gym };
    const save = (body: object) => admin.put(`admin/sessions/${id}`).send({ ...change, ...body });
    await save({ everyWeek: true }).expect(409);
    await save({ day: '2026-12-01' }).expect(400);
    expect((await save({}).expect(200)).body).toEqual({ changed: 1 });
    expect((await latest(coach))?.title).toMatch(/^Changed: Basketball U16/);
    expect((await latest(haya))?.body).toContain('Club gym');

    await admin.post(`admin/sessions/${id}/cancel`).expect(200);
    await admin.post(`admin/sessions/${id}/cancel`).expect(409);
    await save({}).expect(409);
    const after = await admin.read('admin/sessions', adminWeekSchema);
    expect(after.sessions.find((session) => session.id === id)?.state).toBe('CANCELLED');
    const { days } = await haya.read('schedule', scheduleSchema);
    expect(JSON.stringify(days)).not.toContain(id);
  });
});

describe('a season', () => {
  it('goes from the coach’s plan to sessions, once no hall is needed twice', async () => {
    const under16 = await teamId('basketball', 'Under 16');
    const under14 = await teamId('basketball', 'Under 14');
    const read = (team = under16) => admin.read(`admin/season?team=${team}`, seasonPageSchema);
    const page = await read();
    expect(page.season?.name).toBe('Winter season');
    expect(page.team).toMatchObject({ id: under16, status: 'READY' });
    expect(page.clashes.map(({ kind }) => kind)).toEqual(['PLACE', 'COACH']);
    expect(page.calendar.filter(({ state }) => state === 'BREAK')).toHaveLength(12);
    const publish = (id: string) => admin.post(`admin/season-plans/${id}/publish`);
    const planId = page.team?.planId as string;
    await publish(planId).expect(409);

    // Another hall settles the place. The coach still can't be in two halls at once.
    const tuesday = page.team?.week.find(({ weekday }) => weekday === 2);
    const hall1 = await placeId('Indoor Hall 1');
    const hall2 = await placeId('Indoor Hall 2');
    await admin.put(`admin/weekly/${tuesday?.id}`).send({ facilityId: hall2 }).expect(200);
    await admin.put(`admin/weekly/${tuesday?.id}`).send({ facilityId: hall1 }).expect(409);
    expect((await publish(planId).expect(409)).body.message).toContain('Ahmed Samir');

    const season = await coach.read(`coach/season?team=${under14}`, coachSeasonSchema);
    expect(season).toMatchObject({ status: 'DRAFT', clashes: [{ kind: 'COACH' }] });
    const row = { weekday: 1, from: '17:00', to: '18:30', title: 'Ball handling', type: 'COURT' };
    const save = (body: object) =>
      coach.put('coach/season').send({
        teamId: under14,
        seasonId: season.season?.id,
        ready: true,
        sessions: [{ ...row, facilityId: hall1 }],
        ...body,
      });
    const twice = { ...row, facilityId: hall1, from: '18:00', to: '19:00' };
    await save({ sessions: [{ ...row, facilityId: hall1 }, twice] }).expect(400);
    await save({ teamId: await teamId('volleyball', 'Under 18') }).expect(404);
    expect((await save({}).expect(200)).body).toEqual({ clashes: 0 });
    expect((await latest(admin))?.deepLink).toContain('/admin/sessions/season');

    const { sessions } = (await publish(planId).expect(200)).body;
    await publish(planId).expect(409);
    const out = await read();
    expect(out.team?.status).toBe('PUBLISHED');
    expect(out.calendar.filter(({ sessionId }) => sessionId).length).toBe(sessions);
    // Two Tuesdays are in the breaks: 26 January and 9 March.
    const tuesdays = await prisma.session.findMany({
      where: { planSessionId: tuesday?.id },
      orderBy: { startsAt: 'asc' },
    });
    expect(tuesdays).toHaveLength(15);
    expect((await latest(haya))?.title).toBe('Winter season: Basketball U16');
    await save({ teamId: under16 }).expect(409);

    // One change for every week that follows.
    const third = tuesdays[2]?.id as string;
    const body = { day: '2027-01-19', from: '16:00', to: '17:30', facilityId: hall2 };
    await admin
      .put(`admin/sessions/${third}`)
      .send({ ...body, day: '2027-01-20', everyWeek: true })
      .expect(400);
    const { changed } = (
      await admin
        .put(`admin/sessions/${third}`)
        .send({ ...body, everyWeek: true })
        .expect(200)
    ).body;
    expect(changed).toBe(13);
    const moved = await prisma.session.findFirstOrThrow({ where: { id: tuesdays[14]?.id } });
    // Egypt has summer time by then, so the clock on the wall counts.
    expect(moved.startsAt).toEqual(zonedToUtc('2027-04-27', '16:00'));

    const dates = { startsOn: '2027-01-03', endsOn: '2027-05-30', breaks: [] };
    await admin
      .put(`admin/seasons/${page.season?.id}`)
      .send({ name: 'Winter season', ...dates })
      .expect(409);
  });

  it('adds a season and reminds a coach', async () => {
    const summer = {
      name: 'Summer season',
      startsOn: '2027-06-01',
      endsOn: '2027-08-31',
      breaks: [{ name: 'Eid', startsOn: '2027-05-01', endsOn: '2027-05-02' }],
    };
    await admin.post('admin/seasons').send(summer).expect(400);
    const { body } = await admin
      .post('admin/seasons')
      .send({ ...summer, breaks: [] })
      .expect(201);
    await admin
      .post('admin/seasons')
      .send({ ...summer, breaks: [] })
      .expect(409);
    await admin
      .put(`admin/seasons/${body.id}`)
      .send({ ...summer, endsOn: '2027-09-10', breaks: [] })
      .expect(200);
    const remind = (team: string) =>
      admin.post('admin/season-plans/remind').send({ teamId: team, seasonId: body.id });
    await remind(await teamId('basketball', 'Under 14')).expect(200);
    expect((await latest(coach))?.title).toBe(
      'Summer season: the plan of Basketball U14 is missing',
    );
    await remind(await teamId('basketball', 'Under 12')).expect(409);
  });

  it('lets the office place the training times itself', async () => {
    const team = await teamId('basketball', 'Under 12');
    const under14 = await teamId('basketball', 'Under 14');
    const summer = await prisma.season.findFirstOrThrow({ where: { name: 'Summer season' } });
    const hall1 = await placeId('Indoor Hall 1');
    const hall2 = await placeId('Indoor Hall 2');
    const read = () =>
      admin.read(`admin/season?season=${summer.id}&team=${team}`, seasonPageSchema);
    const slot = {
      from: '16:00',
      to: '17:30',
      title: 'Ball handling',
      type: 'COURT',
      facilityId: hall1,
    };
    const add = (body: object) =>
      admin.post('admin/weekly').send({ teamId: team, seasonId: summer.id, ...slot, ...body });
    await coach
      .post('admin/weekly')
      .send({ teamId: team, seasonId: summer.id, weekdays: [0], ...slot })
      .expect(403);
    await add({ weekdays: [] }).expect(400);
    await add({ weekdays: [0], to: '15:00' }).expect(400);
    await add({ weekdays: [0], facilityId: summer.id }).expect(400);
    await add({ weekdays: [0], teamId: summer.id }).expect(404);
    expect((await add({ weekdays: [0, 2, 2] }).expect(201)).body).toEqual({ added: 2 });
    // The team itself, and then another team in the same hall.
    await add({ weekdays: [2], facilityId: hall2 }).expect(409);
    const clash = await add({ teamId: under14, weekdays: [1, 2] }).expect(409);
    expect(clash.body.message).toContain('Indoor Hall 1 is with Basketball U12 on Tuesday');
    await add({ teamId: under14, weekdays: [2], facilityId: hall2 }).expect(201);

    const page = await read();
    expect(page.team).toMatchObject({ status: 'READY', week: [{ weekday: 0 }, { weekday: 2 }] });
    expect(page.others).toMatchObject([
      { team: 'Basketball U14', weekday: 2, coach: 'Ahmed Samir' },
    ]);
    const id = page.team?.week[1]?.id as string;
    const change = (body: object) =>
      admin.put(`admin/weekly/${id}/time`).send({ weekday: 2, ...slot, ...body });
    await change({ facilityId: hall2 }).expect(409);
    await change({ weekday: 0, from: '17:00', to: '18:00' }).expect(409);
    await change({ weekday: 3, from: '16:30', to: '18:00' }).expect(204);
    expect((await read()).team?.week[1]).toMatchObject({ id, weekday: 3, from: '16:30' });

    const { sessions } = (
      await admin.post(`admin/season-plans/${page.team?.planId}/publish`).expect(200)
    ).body;
    const made = (await read()).calendar.filter(({ sessionId }) => sessionId);
    expect(made).toHaveLength(sessions);
    await change({}).expect(409);
    await admin.delete(`admin/weekly/${id}`).expect(409);

    // A week without training is no plan.
    const other = await prisma.trainingPlanSession.findFirstOrThrow({
      where: { plan: { teamId: under14, seasonId: summer.id } },
    });
    await admin.delete(`admin/weekly/${other.id}`).expect(204);
    await admin.delete(`admin/weekly/${other.id}`).expect(404);
    expect(
      await prisma.trainingPlan.count({ where: { teamId: under14, seasonId: summer.id } }),
    ).toBe(0);
  });
});

describe('reports and the overview', () => {
  it('keeps the figures that were chosen', async () => {
    const page = await admin.read(
      'admin/reports?from=2026-12-01&to=2026-12-06',
      adminReportsSchema,
    );
    const booked = page.preview.revenue?.find(({ purpose }) => purpose === 'BOOKING');
    expect(booked?.piastres).toBeGreaterThan(0);
    const save = (body: object) =>
      admin
        .post('admin/reports')
        .send({ from: '2026-12-01', to: '2026-12-06', parts: ['REVENUE'], ...body });
    await save({ parts: [] }).expect(400);
    await save({ to: '2026-11-01' }).expect(400);
    const { id } = (await save({}).expect(201)).body;
    const report = await admin.read(`admin/reports/${id}`, adminReportSchema);
    expect(report.operations).toMatchObject({ members: null, attendance: null, visitors: null });
    expect(report.operations?.revenue).toEqual(page.preview.revenue);
  });

  it('counts an injury summary until somebody opens it', async () => {
    const waiting = async () =>
      (await admin.read('admin/overview', adminOverviewSchema)).waiting.REPORT;
    const before = await waiting();
    const { id } = (
      await doctor
        .post('doctor/injury-summary')
        .send({ from: '2026-09-01', to: '2026-12-06' })
        .expect(201)
    ).body;
    expect(await waiting()).toBe(before + 1);
    const report = await admin.read(`admin/reports/${id}`, adminReportSchema);
    expect(report.injuries?.rows.length).toBeGreaterThan(0);
    expect(await waiting()).toBe(before);
    const other = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
    await prisma.report.update({ where: { id }, data: { clubId: other.id } });
    await admin.get(`admin/reports/${id}`).expect(404);
  });
});
