import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verify } from '@node-rs/argon2';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { zonedToUtc } from '../../src/lib/time.ts';
import { createPrismaClient } from '../../src/server/db/client.ts';
import { forClub, type ClubClient } from '../../src/server/db/for-club.ts';
import { computeStandings, type PlayedMatch } from '../../src/server/matches/standings.ts';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
let gezira: ClubClient;
let other: ClubClient;
let otherId: string;

beforeAll(async () => {
  await seedDemo(prisma, 'Sportex#2026');
  const club = await prisma.club.findUniqueOrThrow({ where: { slug: 'gezira' } });
  const second = await prisma.club.create({ data: { name: 'Other club', slug: 'other' } });
  otherId = second.id;
  gezira = forClub(prisma, club.id);
  other = forClub(prisma, second.id);
});
afterAll(() => prisma.$disconnect());

describe('clubs are kept apart', () => {
  it('shows nothing of another club', async () => {
    const member = await gezira.member.findFirstOrThrow();
    expect(await other.member.count()).toBe(0);
    expect(await other.member.findUnique({ where: { id: member.id } })).toBeNull();
  });

  it('cannot change or delete rows of another club', async () => {
    const court = await gezira.court.findFirstOrThrow();
    const change = { where: { id: court.id }, data: { name: 'Taken over' } };
    expect((await other.court.updateMany(change)).count).toBe(0);
    await expect(other.court.update(change)).rejects.toThrow();
    expect((await other.court.deleteMany()).count).toBe(0);
    expect(await gezira.court.count()).toBe(4);
  });

  it('writes the club of the client, whatever the caller says', async () => {
    const club = await gezira.sport.findFirstOrThrow();
    const sport = await other.sport.create({
      data: { clubId: club.clubId, name: 'Chess', slug: 'chess', category: 'INDIVIDUAL' },
    });
    expect(sport.clubId).toBe(otherId);
  });

  it('refuses tables that have no club', async () => {
    await expect(gezira.webSession.findMany()).rejects.toThrow(/not owned by a club/);
  });
});

describe('court bookings', () => {
  it('gives one hour to one of two members who ask at the same moment', async () => {
    const court = await gezira.court.findFirstOrThrow({ where: { name: 'Padel Court 2' } });
    const [first, second] = await gezira.member.findMany({ take: 2 });
    const startsAt = zonedToUtc('2026-12-20', '18:00');
    const book = (memberId: string) =>
      prisma.booking.create({
        data: {
          clubId: court.clubId,
          courtId: court.id,
          memberId,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 3_600_000),
          hours: [startsAt.toISOString()],
          pricePiastres: 40_000,
          depositPiastres: 10_000,
          bookingSlots: { create: { clubId: court.clubId, courtId: court.id, startsAt } },
        },
      });
    const results = await Promise.allSettled([book(first!.id), book(second!.id)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await gezira.booking.count({ where: { courtId: court.id, startsAt } })).toBe(1);
  });
});

describe('demo club', () => {
  it('has logins that work', async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: 'ahmed.samir@coach.gezira.club' },
    });
    expect(user.role).toBe('COACH');
    expect(await verify(user.passwordHash, 'Sportex#2026')).toBe(true);
    expect(await verify(user.passwordHash, 'wrong')).toBe(false);
  });

  it('has 20 players, 4 courts, 6 trips and 22 sports, each with its photos', async () => {
    const team = await gezira.team.findFirstOrThrow({
      where: { name: 'Under 16', gender: 'FEMALE' },
    });
    expect(await gezira.teamPlayer.count({ where: { teamId: team.id } })).toBe(20);
    const [courts, trips, sports] = await Promise.all([
      gezira.court.findMany(),
      gezira.trip.findMany({ where: { status: 'OPEN' } }),
      gezira.sport.findMany(),
    ]);
    expect([courts.length, trips.length, sports.length]).toEqual([4, 6, 22]);
    expect([...courts, ...trips, ...sports].every((row) => row.imageId)).toBe(true);
    expect(trips.every((trip) => (trip.gallery as string[]).length === 2)).toBe(true);
  });

  it('gives Haya 94% attendance, 47 of 50', async () => {
    const haya = await gezira.teamPlayer.findFirstOrThrow({
      where: { member: { fullName: 'Haya Tanany' } },
      include: { attendances: true },
    });
    const attended = haya.attendances.filter((a) => a.status === 'ATTENDED').length;
    expect([attended, haya.attendances.length]).toEqual([47, 50]);
  });

  it('puts the team third in the league', async () => {
    const league = await gezira.competition.findFirstOrThrow({
      include: { competitionEntries: true, matches: { where: { status: 'PLAYED' } } },
    });
    const table = computeStandings(
      league.competitionEntries,
      league.matches as PlayedMatch[],
      league,
    );
    expect(table.slice(0, 3).map((row) => row.name)).toEqual([
      'Ahly U16',
      'Zamalek U16',
      'Our team',
    ]);
    expect(table[2]).toMatchObject({ played: 10, won: 7, lost: 3, points: 14 });
  });

  it('has one record of the Friday match, and it is a league match', async () => {
    const match = await gezira.match.findFirstOrThrow({
      where: { status: 'SCHEDULED' },
      include: { session: true, competition: true },
    });
    expect(match.opponentName).toBe('Ahly U16');
    expect(match.competition?.name).toBe('Basketball U16 League');
    expect(match.session?.startsAt).toEqual(match.startsAt);
  });

  it('keeps one player of the team on medical hold', async () => {
    const players = await gezira.teamPlayer.findMany({
      where: { team: { name: 'Under 16', gender: 'FEMALE' } },
      include: {
        member: { include: { clearances: { orderBy: { effectiveAt: 'desc' }, take: 1 } } },
      },
    });
    const held = players.filter((p) => p.member.clearances[0]?.status === 'MEDICAL_HOLD');
    expect(held.map((p) => p.member.fullName)).toEqual(['Zeina Mahmoud']);
  });

  it('reads drills and Arabic text back as they were written', async () => {
    const session = await gezira.session.findFirstOrThrow({ where: { title: 'Gym: Lower body' } });
    expect(session.drills).toContainEqual({ name: 'Back squat', sets: '4×6' });
    const member = await gezira.member.findFirstOrThrow();
    await gezira.member.update({ where: { id: member.id }, data: { fullNameAr: 'هيا طناني' } });
    expect(await gezira.member.findUnique({ where: { id: member.id } })).toMatchObject({
      fullNameAr: 'هيا طناني',
    });
  });
});
