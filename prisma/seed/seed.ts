import { randomUUID } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { zonedToUtc } from '../../src/lib/time.ts';
import type { PrismaClient } from '../../src/generated/mysql/client.ts';
import type { StaffRole } from '../../src/generated/mysql/enums.ts';
import { attendanceFor } from './attendance.ts';
import * as data from './data.ts';
import { seedHistory } from './history.ts';
import { seedClubOperations } from './operations.ts';

const egp = (amount: number) => amount * 100;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const pad = (n: number) => String(n).padStart(2, '0');

const slugOf = (sport: string) => sport.toLowerCase().replaceAll(' ', '-');

/** Fills an empty database with the demo club. Returns false if the demo club already exists. */
export async function seedDemo(prisma: PrismaClient, password: string): Promise<boolean> {
  const club = await prisma.club.findUnique({ where: { slug: data.DEMO_SLUG } });
  if (club) return false;
  const passwordHash = await hash(password);
  // One transaction, so a failed seed leaves nothing behind.
  await prisma.$transaction((tx) => seed(tx as PrismaClient, passwordHash), { timeout: 120_000 });
  return true;
}

async function seed(tx: PrismaClient, passwordHash: string) {
  const club = await tx.club.create({ data: { name: 'Gezira Club (demo)', slug: data.DEMO_SLUG } });
  const clubId = club.id;

  // Logins and staff
  const addUser = (email: string, role: 'MEMBER' | StaffRole) =>
    tx.user.create({ data: { clubId, email, role, passwordHash, status: 'ACTIVE' } });
  const addStaff = async (
    email: string,
    role: StaffRole,
    staffNo: string,
    fullName: string,
    title: string,
  ) => {
    const user = await addUser(email, role);
    return tx.staff.create({ data: { clubId, userId: user.id, role, staffNo, fullName, title } });
  };
  const coach = await addStaff(
    'ahmed.samir@coach.gezira.club',
    'COACH',
    'COA-2001',
    'Ahmed Samir',
    'Coach • Basketball U16',
  );
  const doctor = await addStaff(
    'nour.hassan@doctor.gezira.club',
    'DOCTOR',
    'DOC-3001',
    'Dr. Nour Hassan',
    'Club Medical Team',
  );
  const admin = await addStaff(
    'admin@gezira.club',
    'ADMIN',
    'ADM-1001',
    'Laila Mostafa',
    'Club administration',
  );
  const gate = await addStaff('gate@gezira.club', 'GATE', 'GTE-4001', 'Mahmoud Sayed', 'Main gate');

  // Plans, members and the Tanany family
  const plans = {
    MAIN: await tx.membershipPlan.create({
      data: {
        clubId,
        name: 'Main member, 1 year',
        memberType: 'MAIN',
        months: 12,
        pricePiastres: egp(1500),
      },
    }),
    AFFILIATE: await tx.membershipPlan.create({
      data: {
        clubId,
        name: 'Affiliate member, 1 year',
        memberType: 'AFFILIATE',
        months: 12,
        pricePiastres: egp(1500),
      },
    }),
  };
  const addMember = async (m: {
    no: string;
    name: string;
    born: string;
    gender?: 'FEMALE' | 'MALE';
    type?: 'MAIN' | 'AFFILIATE';
    email?: string;
    /** False for a member who has not signed up yet. */
    login?: boolean;
  }) => {
    const user = m.email && m.login !== false ? await addUser(m.email, 'MEMBER') : null;
    const type = m.type ?? 'AFFILIATE';
    const member = await tx.member.create({
      data: {
        clubId,
        userId: user?.id,
        membershipNo: m.no,
        fullName: m.name,
        email: m.email,
        type,
        gender: m.gender ?? 'FEMALE',
        birthDate: day(m.born),
        memberSince: day('2024-09-01'),
        guardianConsentAt: m.born > '2008-12-05' ? day('2024-09-01') : null,
      },
    });
    const membership = await tx.membership.create({
      data: {
        clubId,
        memberId: member.id,
        planId: plans[type].id,
        startsOn: day('2026-12-01'),
        endsOn: day('2027-11-30'),
        status: 'ACTIVE',
      },
    });
    return { ...member, membershipId: membership.id };
  };
  const ahmed = await addMember({
    no: '204515',
    name: 'Ahmed Tanany',
    born: '1979-06-17',
    gender: 'MALE',
    type: 'MAIN',
    email: 'ahmed.tanany@example.com',
  });
  const mona = await addMember({ no: '204516', name: 'Mona Adel', born: '1983-05-03' });
  const salma = await addMember({ no: '204517', name: 'Salma Tanany', born: '2013-01-09' });
  const haya = await addMember({
    no: '204518',
    name: 'Haya Tanany',
    born: '2010-03-14',
    email: 'haya.tanany@example.com',
  });
  // In the club record but not linked yet: this is who "Add family member" finds.
  await addMember({ no: '204519', name: 'Youssef Tanany', born: '2015-08-22', gender: 'MALE' });
  // Over 21 and an affiliate, so they can apply to become a main member.
  const omar = await addMember({
    no: '204530',
    name: 'Omar Khalil',
    born: '2001-04-18',
    gender: 'MALE',
    email: 'omar.khalil@example.com',
  });
  // Has a club record and no login, for trying the sign-up flow.
  await addMember({
    no: '204540',
    name: 'Nadine Mostafa',
    born: '1998-10-02',
    email: 'nadine.mostafa@example.com',
    login: false,
  });

  await tx.familyLink.createMany({
    data: [
      [haya, ahmed, 'FATHER'],
      [haya, mona, 'MOTHER'],
      [haya, salma, 'SISTER'],
      [ahmed, mona, 'SPOUSE'],
      [ahmed, haya, 'DAUGHTER'],
      [ahmed, salma, 'DAUGHTER'],
    ].map(([owner, member, relation]) => ({
      clubId,
      ownerId: (owner as typeof haya).id,
      memberId: (member as typeof haya).id,
      relation: relation as 'FATHER',
    })),
  });

  // Sports and teams
  let teamId = '';
  for (const s of data.sports) {
    const sport = await tx.sport.create({
      data: {
        clubId,
        name: s.name,
        slug: slugOf(s.name),
        category: s.category,
        imageId: `sport-${slugOf(s.name)}`,
      },
    });
    const base = { clubId, sportId: sport.id, season: data.SEASON };
    if (!s.teams) {
      await tx.team.create({
        data: { ...base, name: 'Academy training', kind: 'PROGRAMME', capacity: 40 },
      });
      continue;
    }
    await tx.team.createMany({
      data: [6, 7, 8, 9, 10].map((age) => ({
        ...base,
        name: `Academy ${age}`,
        kind: 'ACADEMY' as const,
        bornFrom: 2026 - age,
        bornTo: 2026 - age,
        capacity: 30,
      })),
    });
    for (const age of [12, 14, 16, 18, 20]) {
      const isDemoTeam = s.name === 'Basketball' && age === 16;
      const team = await tx.team.create({
        data: {
          ...base,
          name: `Under ${age}`,
          kind: 'TEAM',
          bornFrom: 2026 - age,
          bornTo: 2027 - age,
          // Basketball Under 18 has one place and it is taken: it shows "Team is full".
          capacity: s.name === 'Basketball' && age === 18 ? 1 : 25,
          ...(isDemoTeam && { coachId: coach.id, gender: 'FEMALE' as const }),
        },
      });
      if (isDemoTeam) teamId = team.id;
      if (s.name === 'Basketball' && age === 18) {
        const player = await addMember({ no: '204550', name: 'Jana Sherif', born: '2008-06-11' });
        await tx.teamPlayer.create({
          data: {
            clubId,
            teamId: team.id,
            memberId: player.id,
            shirtNo: 4,
            joinedOn: day('2026-09-01'),
          },
        });
      }
    }
  }

  // Basketball U16 roster
  const players = new Map<string, { id: string; memberId: string }>();
  for (const [i, [name, position]] of data.roster.entries()) {
    const member =
      name === 'Haya Tanany'
        ? haya
        : await addMember({
            no: String(204601 + i),
            name,
            born: `${2010 + (i % 2)}-${pad((i % 12) + 1)}-${pad(i + 3)}`,
            ...(name === 'Zeina Mahmoud' && { email: 'zeina.mahmoud@example.com' }),
          });
    const player = await tx.teamPlayer.create({
      data: {
        clubId,
        teamId,
        memberId: member.id,
        shirtNo: i + 1,
        position,
        joinedOn: day('2024-09-01'),
      },
    });
    players.set(name, { id: player.id, memberId: member.id });
    await tx.clearance.create({
      data: {
        clubId,
        memberId: member.id,
        doctorId: doctor.id,
        status: 'CLEARED',
        effectiveAt: zonedToUtc('2026-12-01', '09:00'),
      },
    });
  }
  const player = (name: string) => {
    const found = players.get(name);
    if (!found) throw new Error(`Not on the roster: ${name}`);
    return found;
  };

  // Past sessions with attendance
  const past: { id: string; month: string }[] = [];
  for (const [month, count] of data.pastSessionsPerMonth) {
    for (let i = 0; i < count; i++) {
      const date = `${month}-${pad(month === '2026-12' ? i + 1 : Math.floor(i * 1.8) + 1)}`;
      const id = randomUUID();
      past.push({ id, month });
      await tx.session.create({
        data: {
          id,
          clubId,
          teamId,
          type: 'COURT',
          title: 'Team training',
          location: 'Indoor Hall 1',
          drills: [],
          startsAt: zonedToUtc(date, '18:00'),
          endsAt: zonedToUtc(date, '19:30'),
        },
      });
    }
  }
  const attendance = data.roster.flatMap(([name, , percent]) => {
    const row = (sessionId: string, attended: boolean) => ({
      clubId,
      sessionId,
      playerId: player(name).id,
      status: attended ? ('ATTENDED' as const) : ('ABSENT' as const),
    });
    if (name === 'Haya Tanany') {
      return data.pastSessionsPerMonth.flatMap(([month, , attended]) =>
        past.filter((s) => s.month === month).map((s, i) => row(s.id, i < attended)),
      );
    }
    const { attended, total } = attendanceFor(percent, past.length);
    // Absences come first, apart from one in December for some players.
    const late = data.absentInDecember.indexOf(name);
    const early = total - attended - (late < 0 ? 0 : 1);
    return past
      .slice(-total)
      .map((s, i) => row(s.id, i >= early && !(late >= 0 && i === total - 1 - (late % 3))));
  });
  await tx.attendance.createMany({ data: attendance });

  for (const s of data.week) {
    await tx.session.create({
      data: {
        clubId,
        teamId,
        type: s.type,
        title: s.title,
        location: s.location,
        summary: s.summary,
        drills: s.drills,
        startsAt: zonedToUtc(s.day, s.from),
        endsAt: zonedToUtc(s.day, s.to),
      },
    });
  }

  // League, matches and player statistics
  const competition = await tx.competition.create({
    data: { clubId, name: 'Basketball U16 League', season: data.SEASON },
  });
  const entries = new Map<string, string>();
  for (const e of data.league) {
    // The stored matches are added on top of the base, so take them out of the season totals.
    const known = data.matches.flatMap((m) =>
      !m.score
        ? []
        : e.own
          ? [m.score]
          : m.opponent === e.name
            ? [[m.score[1], m.score[0]] as const]
            : [],
    );
    const sum = (pick: (s: readonly [number, number]) => number) =>
      known.reduce((n, s) => n + pick(s), 0);
    const entry = await tx.competitionEntry.create({
      data: {
        clubId,
        competitionId: competition.id,
        teamId: e.own ? teamId : null,
        name: e.name,
        shortName: e.short,
        baseWon: e.won - sum(([a, b]) => Number(a > b)),
        baseDrawn: e.drawn - sum(([a, b]) => Number(a === b)),
        baseLost: e.lost - sum(([a, b]) => Number(a < b)),
        baseFor: e.for - sum(([a]) => a),
        baseAgainst: e.against - sum(([, b]) => b),
      },
    });
    entries.set(e.name, entry.id);
  }
  for (const m of data.matches) {
    const startsAt = zonedToUtc(m.day, '16:00');
    const location =
      m.venue === 'HOME' ? 'Indoor Hall 1' : `${m.opponent.replace(' U16', '')} hall`;
    const session = await tx.session.create({
      data: {
        clubId,
        teamId,
        type: 'MATCH',
        title: `Match day: ${m.opponent}`,
        location,
        startsAt,
        endsAt: zonedToUtc(m.day, '17:30'),
        summary: 'Arrive 3:00 PM in club match kit',
        drills: [
          { time: '15:00', name: 'Arrive in club match kit' },
          { time: '15:15', name: 'Warm-up' },
          { time: '16:00', name: 'Match' },
          { name: 'Cool-down and review' },
        ],
      },
    });
    const match = await tx.match.create({
      data: {
        clubId,
        teamId,
        competitionId: competition.id,
        opponentEntryId: entries.get(m.opponent),
        sessionId: session.id,
        opponentName: m.opponent,
        round: m.round,
        startsAt,
        location,
        venue: m.venue,
        ...(m.score && { status: 'PLAYED', scoreFor: m.score[0], scoreAgainst: m.score[1] }),
      },
    });
    // The players' averages are over rounds 5 to 10.
    if (!m.hayaRating) continue;
    for (const [name, [average, line, [effort, skill, teamwork]]] of Object.entries(
      data.playerLines,
    )) {
      const playerId = player(name).id;
      const points = m.points?.[name] ?? 0;
      const isHaya = name === 'Haya Tanany';
      if (points > 0)
        await tx.matchScorer.create({ data: { clubId, matchId: match.id, playerId, points } });
      await tx.playerStat.create({
        data: {
          clubId,
          matchId: match.id,
          playerId,
          points,
          ratingPercent: isHaya ? m.hayaRating : average + (data.ratingSwing[m.round] ?? 0),
          assists: isHaya ? (data.hayaAssists[m.round] ?? 0) : 0,
          // Round 8 is as in the design. The other rounds move a little around it.
          ...Object.fromEntries(
            data.lineFields
              .map((field, i): [string, number] => [
                field,
                m.round === 8
                  ? (line[i] ?? 0)
                  : Math.max(0, (line[i] ?? 0) + (((m.round + i) % 3) - 1)),
              ])
              // The design gives the assists of this player for each round.
              .filter(([field]) => !(isHaya && field === 'assists' && m.round !== 8)),
          ),
          ...shotsFor(points),
        },
      });
      if (m.round === 8)
        await tx.playerRating.create({
          data: {
            clubId,
            sessionId: session.id,
            playerId,
            ratedById: coach.id,
            effort: effort as number,
            skill: skill as number,
            teamwork: teamwork as number,
          },
        });
    }
  }
  const hayaPlayerId = player('Haya Tanany').id;
  await tx.playerSkill.createMany({
    data: [
      {
        clubId,
        playerId: hayaPlayerId,
        month: day('2026-11-01'),
        attacking: 78,
        defending: 70,
        passing: 80,
        fitness: 84,
        teamwork: 82,
      },
      {
        clubId,
        playerId: hayaPlayerId,
        month: day('2026-12-01'),
        attacking: 84,
        defending: 76,
        passing: 85,
        fitness: 88,
        teamwork: 86,
      },
    ],
  });
  await tx.coachComment.create({
    data: {
      clubId,
      playerId: hayaPlayerId,
      coachId: coach.id,
      createdAt: zonedToUtc('2026-12-03', '20:00'),
      body: 'Haya reads the game well and her jump shot has improved. Next focus: faster recovery in defence.',
    },
  });

  // Requests for today, so that the console and the gate have something to do.
  await tx.visitorInvite.createMany({
    data: (
      [
        ['Karim Sameh Fouad', '1995-02-03', '18:30'],
        ['Nada Hesham', '1999-07-21', '19:05'],
        ['Sherif Gamal', '1988-11-12', '20:40'],
      ] as const
    ).map(([visitorName, born, asked], index) => ({
      clubId,
      memberId: omar.id,
      reference: `VIS-2612-000${index + 1}`,
      visitorName,
      visitorBirthDate: day(born),
      visitDate: day('2026-12-06'),
      createdAt: zonedToUtc('2026-12-05', asked),
    })),
  });

  // Medical. The coach screens keep Haya cleared, so the open case is Zeina's.
  const zeina = player('Zeina Mahmoud');
  const report = await tx.injuryReport.create({
    data: {
      clubId,
      playerId: zeina.id,
      coachId: coach.id,
      bodyArea: 'ANKLE',
      side: 'RIGHT',
      painLevel: 6,
      status: 'IN_REVIEW',
      description:
        'Zeina landed on another player’s foot after a rebound. The right ankle is swelling.',
      happenedAt: zonedToUtc('2026-12-04', '16:40'),
      createdAt: zonedToUtc('2026-12-04', '16:55'),
    },
  });
  const zeinaCase = await tx.medicalCase.create({
    data: {
      clubId,
      memberId: zeina.memberId,
      injuryReportId: report.id,
      doctorId: doctor.id,
      diagnosis: 'Right ankle sprain, grade 2',
      severity: 'Moderate',
      createdAt: zonedToUtc('2026-12-04', '18:00'),
    },
  });
  await tx.clearance.create({
    data: {
      clubId,
      memberId: zeina.memberId,
      doctorId: doctor.id,
      injuryReportId: report.id,
      status: 'MEDICAL_HOLD',
      effectiveAt: zonedToUtc('2026-12-04', '18:00'),
    },
  });
  await tx.recoveryPlan.create({
    data: {
      clubId,
      medicalCaseId: zeinaCase.id,
      doctorId: doctor.id,
      title: 'Right ankle sprain • grade 2',
      summary:
        'The ligaments on the outside of your ankle were stretched. This is common in basketball and usually heals well with rest and the right exercises.',
      startsOn: day('2026-12-05'),
      returnOn: day('2026-12-26'),
      sentAt: zonedToUtc('2026-12-04', '20:15'),
      sections: {
        roadmap: [
          { title: 'Rest & protect', from: '2026-12-05', to: '2026-12-11' },
          { title: 'Rehab exercises', from: '2026-12-12', to: '2026-12-21' },
          { title: 'Back to training', from: '2026-12-22' },
        ],
        treatment: [
          { title: 'Wear the compression bandage', note: 'When you are walking around' },
          { title: 'Keep your foot raised', note: 'When sitting or lying down' },
          { title: 'Ice the ankle', note: '15 minutes', timesPerDay: 3 },
          { title: 'Take pain relief only as advised', note: 'Ask the medical desk if unsure' },
          { title: 'Gentle ankle movements', unlocksOn: '2026-12-08' },
        ],
        canDo: [
          'Go to school as normal',
          'Walk short distances with the bandage on',
          'Do light upper-body exercises, sitting down',
          'Join team meetings and watch training',
        ],
        avoid: [
          'Running, jumping or basketball training',
          'Playing matches until you are cleared',
          'Walking barefoot on hard floors',
          'Hot baths in the first 3 days',
        ],
        checkUp: {
          at: '2026-12-19T09:00:00Z',
          place: 'Club medical room',
          note: 'Bring your bandage and any questions. The doctor will decide if you can start training again.',
        },
        contactIf: [
          'The swelling or pain gets worse',
          'You feel numbness or tingling in your foot',
          'You cannot put any weight on your foot',
        ],
      },
    },
  });
  await tx.medicalCase.create({
    data: {
      clubId,
      memberId: haya.id,
      doctorId: doctor.id,
      diagnosis: 'Left knee strain',
      severity: 'Mild',
      status: 'CLOSED',
      createdAt: zonedToUtc('2026-03-20', '12:00'),
      closedAt: zonedToUtc('2026-04-14', '12:00'),
    },
  });

  // The demo accounts see only what they did themselves. The other players take the rest.
  const others = [...players]
    .filter(([name]) => name !== 'Haya Tanany' && name !== 'Zeina Mahmoud')
    .map(([, { memberId }]) => memberId);

  // Courts and bookings: 4, 7 and 9 PM are taken on every court from 5 to 9 December
  for (const [n, c] of data.courts.entries()) {
    const court = await tx.court.create({
      data: {
        clubId,
        name: c.name,
        sport: c.sport,
        surface: c.surface,
        imageId: c.image,
        players: c.players,
        pricePiastres: egp(c.egp),
        depositPiastres: egp(100),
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
    for (const [d, date] of [5, 6, 7, 8, 9].entries()) {
      for (const [h, hour] of [16, 19, 21].entries()) {
        const startsAt = zonedToUtc(`2026-12-${pad(date)}`, `${hour}:00`);
        const isHaya = c.name === 'Padel Court 1' && date === 5 && hour === 16;
        const isOmar = c.name === 'Padel Court 1' && date === 6 && hour === 16;
        await tx.booking.create({
          data: {
            clubId,
            courtId: court.id,
            memberId: isHaya
              ? haya.id
              : isOmar
                ? omar.id
                : others[(n * 15 + d * 3 + h) % others.length]!,
            status: 'CONFIRMED',
            reviewedAt: zonedToUtc('2026-12-04', '12:00'),
            reviewerId: admin.userId,
            startsAt,
            endsAt: new Date(startsAt.getTime() + 3_600_000),
            hours: [startsAt.toISOString()],
            pricePiastres: egp(c.egp),
            depositPiastres: egp(isHaya ? 300 : 100),
            bookingSlots: { create: { clubId, courtId: court.id, startsAt } },
          },
        });
      }
    }
  }

  // Trips: other members already hold the seats that the screens do not show as free
  const capacity = 22;
  for (const t of data.trips) {
    const taken = capacity - t.seatsLeft;
    const going = [...(t.city === 'Luxor' ? [omar.id] : []), ...others].slice(0, taken);
    if (going.length < taken) throw new Error(`${t.title} needs ${taken} members`);
    const trip = await tx.trip.create({
      data: {
        clubId,
        title: t.title,
        city: t.city,
        summary: t.summary,
        included: [...t.included],
        imageId: t.image,
        gallery: [`${t.image}-2`, `${t.image}-3`],
        meetingPoint: 'Club main gate',
        startsAt: zonedToUtc(t.from[0], t.from[1]),
        endsAt: zonedToUtc(t.to[0], t.to[1]),
        pricePiastres: egp(t.egp),
        capacity,
      },
    });
    for (const [i, memberId] of going.entries()) {
      const key = `TRP-${t.from[0].slice(5).replace('-', '')}-${String(i + 1).padStart(4, '0')}`;
      await tx.tripBooking.create({
        data: {
          clubId,
          tripId: trip.id,
          memberId,
          reference: key,
          createdAt: zonedToUtc('2026-12-02', '12:00'),
          people: 1,
          totalPiastres: egp(t.egp),
          status: 'CONFIRMED',
          passengers: { create: { clubId, memberId, seatOnTripId: trip.id } },
          payments: {
            create: {
              clubId,
              memberId,
              purpose: 'TRIP',
              description: t.title,
              amountPiastres: egp(t.egp),
              method: 'CARD',
              provider: 'mock',
              providerRef: `seed-${key}`,
              idempotencyKey: `seed-${key}`,
              status: 'SUCCEEDED',
              paidAt: zonedToUtc('2026-12-02', '12:00'),
            },
          },
        },
      });
    }
  }

  const hayaBooking = await tx.booking.findFirstOrThrow({ where: { clubId, memberId: haya.id } });
  for (const [i, p] of data.hayaPayments.entries()) {
    await tx.payment.create({
      data: {
        clubId,
        memberId: haya.id,
        purpose: p.purpose,
        description: p.description,
        amountPiastres: egp(p.egp),
        method: 'CARD',
        provider: 'mock',
        providerRef: `seed-${i + 1}`,
        idempotencyKey: `seed-${i + 1}`,
        status: 'SUCCEEDED',
        paidAt: zonedToUtc(p.day, '12:00'),
        ...(p.description === 'Padel court booking' && { bookingId: hayaBooking.id }),
      },
    });
  }

  const renewal = await tx.payment.findFirstOrThrow({ where: { clubId, purpose: 'RENEWAL' } });
  const { id: renewalId } = await tx.renewal.create({
    data: {
      clubId,
      memberId: haya.id,
      amountPiastres: renewal.amountPiastres,
      completedAt: renewal.paidAt,
    },
  });
  await tx.payment.update({ where: { id: renewal.id }, data: { renewalId } });
  await tx.membership.update({ where: { id: haya.membershipId }, data: { renewalId } });

  await seedHistory(tx, { clubId, members: others, planId: plans.AFFILIATE.id });

  // News, contact details and notifications
  await tx.setting.create({
    data: {
      clubId,
      key: 'contact',
      value: { email: 'office@gezira.example', phone: '+20 2 5550 0100' },
    },
  });
  for (const s of data.stories) {
    await tx.announcement.create({
      data: {
        clubId,
        authorId: admin.userId,
        title: s.title,
        tag: s.tag,
        body: s.body,
        imageId: `news-${s.image}`,
        publishedAt: zonedToUtc(s.published, '10:00'),
      },
    });
  }
  const news = new Map<string, string>();
  for (const a of data.announcements) {
    const { id } = await tx.announcement.create({
      data: {
        clubId,
        authorId: admin.userId,
        title: a.title,
        body: a.body,
        imageId: `news-${a.image}`,
        eventPlace: a.place,
        eventAt: zonedToUtc(a.event[0], a.event[1]),
        publishedAt: zonedToUtc(a.published, '10:00'),
      },
    });
    news.set(a.title, id);
  }
  const userId = haya.userId as string;
  const booking = await tx.booking.findFirstOrThrow({ where: { memberId: haya.id } });
  await tx.notification.createMany({
    data: [
      {
        type: 'TRAINING',
        title: 'Training reminder',
        body: 'Gym: Lower body, Sun 6 Dec at 5:00 PM',
        deepLink: '/schedule?day=2026-12-06',
        createdAt: zonedToUtc('2026-12-05', '09:00'),
      },
      {
        type: 'MATCH',
        title: 'Match day on Friday',
        body: 'Basketball U16 vs Ahly U16. Arrive by 3:00 PM',
        deepLink: '/schedule?day=2026-12-11',
        createdAt: zonedToUtc('2026-12-05', '07:00'),
      },
      {
        type: 'ANNOUNCEMENT',
        title: 'Family Sports Day',
        body: 'Sat 12 Dec at the main field',
        deepLink: `/news/${news.get('Family Sports Day')}`,
        createdAt: zonedToUtc('2026-12-04', '10:00'),
      },
      {
        type: 'PAYMENT',
        title: 'Payment received',
        body: 'EGP 1,500 for your membership renewal',
        deepLink: '/payments',
        createdAt: zonedToUtc('2026-12-01', '12:00'),
        readAt: zonedToUtc('2026-12-01', '13:00'),
      },
      {
        type: 'BOOKING',
        title: 'Booking confirmed',
        body: 'Padel Court 1, Sat 5 Dec',
        deepLink: `/bookings/${booking.id}`,
        createdAt: zonedToUtc('2026-11-18', '12:00'),
        readAt: zonedToUtc('2026-11-18', '13:00'),
      },
      {
        type: 'FAMILY',
        title: 'Family membership',
        body: 'Review your family members’ details',
        deepLink: '/family',
        createdAt: zonedToUtc('2026-11-15', '12:00'),
        readAt: zonedToUtc('2026-11-15', '13:00'),
      },
    ].map((n) => ({ ...n, type: n.type as 'TRAINING', clubId, userId })),
  });
  await tx.notification.create({
    data: {
      clubId,
      userId: (await tx.member.findUniqueOrThrow({ where: { id: zeina.memberId } }))
        .userId as string,
      type: 'RECOVERY_PLAN',
      title: 'Your recovery plan is ready',
      body: 'Dr. Nour Hassan sent your diagnosis and plan',
      deepLink: '/recovery',
      createdAt: zonedToUtc('2026-12-04', '20:15'),
    },
  });

  await seedClubOperations(tx, {
    clubId,
    teamId,
    coach,
    doctor,
    admin,
    gate,
    addMember,
    mona: mona.id,
  });
}

/** Shots that add up to these points: at most two threes, the rest twos and a free throw. */
function shotsFor(points: number) {
  const threesMade = Math.min(2, Math.floor(points / 3));
  const rest = points - threesMade * 3;
  const freeThrowsMade = rest % 2;
  const fieldGoalsMade = threesMade + (rest - freeThrowsMade) / 2;
  return {
    fieldGoalsMade,
    fieldGoalsTried: fieldGoalsMade + (points > 0 ? 2 : 4),
    threesMade,
    threesTried: threesMade,
    freeThrowsMade,
    freeThrowsTried: freeThrowsMade,
  };
}
