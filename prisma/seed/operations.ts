import type { PrismaClient, Staff } from '../../src/generated/mysql/client.ts';
import { zonedToUtc } from '../../src/lib/time.ts';

interface Context {
  clubId: string;
  /** Basketball Under 16. */
  teamId: string;
  coach: Staff;
  doctor: Staff;
  admin: Staff;
  gate: Staff;
  mona: string;
  addMember: (m: {
    no: string;
    name: string;
    born: string;
    gender?: 'FEMALE' | 'MALE';
  }) => Promise<{ id: string }>;
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** What only the website shows: facilities, equipment, season plans, other teams and bookings. */
export async function seedClubOperations(tx: PrismaClient, ctx: Context) {
  const { clubId, coach, doctor, admin } = ctx;

  // Facilities. Sessions and plans point at them by name.
  const facilities = new Map<string, string>();
  for (const [name, kind, imageId] of [
    ['Indoor Hall 1', 'HALL', 'facility-hall'],
    ['Indoor Hall 2', 'HALL', 'facility-hall'],
    ['Club gym', 'GYM', 'facility-gym'],
    ['Olympic pool', 'POOL', 'facility-pool'],
    ['Squash courts', 'COURTS', 'facility-squash'],
    ['Clubhouse', 'CLUBHOUSE', 'facility-clubhouse'],
  ] as const) {
    const { id } = await tx.facility.create({ data: { clubId, name, kind, imageId } });
    facilities.set(name, id);
    await tx.session.updateMany({ where: { clubId, location: name }, data: { facilityId: id } });
  }
  const facility = (name: string) => {
    const id = facilities.get(name);
    if (!id) throw new Error(`Unknown facility: ${name}`);
    return id;
  };

  // Staff Club Admin - Facility booking & maintenance: three paid bookings to look at.
  const hassan = await ctx.addMember({
    no: '204522',
    name: 'Hassan Ali',
    born: '1990-02-11',
    gender: 'MALE',
  });
  const tarek = await ctx.addMember({
    no: '204537',
    name: 'Tarek Nabil',
    born: '1987-09-30',
    gender: 'MALE',
  });
  for (const [courtName, memberId, date, hour] of [
    ['Padel Court 1', ctx.mona, '2026-12-09', '17:00'],
    ['Football 5v5 Court', hassan.id, '2026-12-09', '20:00'],
    ['Football 7v7 Court', tarek.id, '2026-12-10', '18:00'],
  ] as const) {
    const court = await tx.court.findFirstOrThrow({ where: { clubId, name: courtName } });
    const startsAt = zonedToUtc(date, hour);
    const booking = await tx.booking.create({
      data: {
        clubId,
        courtId: court.id,
        memberId,
        status: 'CONFIRMED',
        startsAt,
        endsAt: new Date(startsAt.getTime() + 3_600_000),
        hours: [startsAt.toISOString()],
        pricePiastres: court.pricePiastres,
        depositPiastres: court.depositPiastres,
        bookingSlots: { create: { clubId, courtId: court.id, startsAt } },
      },
    });
    await tx.payment.create({
      data: {
        clubId,
        memberId,
        bookingId: booking.id,
        purpose: 'BOOKING',
        description: `${courtName} deposit`,
        amountPiastres: court.depositPiastres,
        method: 'CARD',
        provider: 'mock',
        providerRef: `seed-booking-${booking.id}`,
        idempotencyKey: `seed-booking-${booking.id}`,
        status: 'SUCCEEDED',
        paidAt: zonedToUtc('2026-12-05', '19:00'),
      },
    });
  }
  const pitch = await tx.court.findFirstOrThrow({ where: { clubId, name: 'Football 7v7 Court' } });
  await tx.maintenanceWindow.create({
    data: {
      clubId,
      courtId: pitch.id,
      createdById: admin.userId,
      startsAt: zonedToUtc('2026-12-06', '14:00'),
      endsAt: zonedToUtc('2026-12-06', '15:00'),
      details: 'Turf brushing and line check',
    },
  });

  // Equipment: Staff Club Admin - Equipment requests, Staff Coach - Request equipment.
  const items = new Map<string, string>();
  for (const [name, total, inUse, imageId] of [
    ['Basketballs, size 6', 32, 12, 'equipment-balls'],
    ['Training cones (set)', 10, 8, 'equipment-cones'],
    ['Training bibs', 60, 24, 'equipment-bibs'],
    ['Portable goals', 6, 2, 'equipment-goals'],
    ['Nets', 12, 4, 'equipment-nets'],
    ['First-aid kits', 14, 6, 'equipment-first-aid'],
  ] as const) {
    const { id } = await tx.equipmentItem.create({ data: { clubId, name, total, inUse, imageId } });
    items.set(name, id);
  }
  for (const [name, quantity, neededOn, status, askedOn] of [
    ['Basketballs, size 6', 12, '2026-12-10', 'WAITING', '2026-12-05'],
    ['Training cones (set)', 6, '2026-12-08', 'WAITING', '2026-12-05'],
    ['Training bibs', 24, '2026-11-30', 'CONFIRMED', '2026-11-28'],
  ] as const) {
    await tx.equipmentRequest.create({
      data: {
        clubId,
        itemId: items.get(name) as string,
        coachId: coach.id,
        quantity,
        neededOn: day(neededOn),
        status,
        createdAt: zonedToUtc(askedOn, '13:00'),
        ...(status === 'CONFIRMED' && {
          reviewerId: admin.userId,
          reviewedAt: zonedToUtc('2026-11-29', '10:00'),
        }),
      },
    });
  }

  // Winter season: Staff Club Admin - Season schedule.
  const season = await tx.season.create({
    data: {
      clubId,
      name: 'Winter season',
      startsOn: day('2027-01-03'),
      endsOn: day('2027-04-30'),
      breaks: {
        create: [
          {
            clubId,
            name: 'Mid-term break',
            startsOn: day('2027-01-24'),
            endsOn: day('2027-01-30'),
          },
          { clubId, name: 'Eid break', startsOn: day('2027-03-09'), endsOn: day('2027-03-13') },
        ],
      },
    },
  });
  const basketball = await tx.sport.findFirstOrThrow({ where: { clubId, slug: 'basketball' } });
  const under14 = await tx.team.findFirstOrThrow({
    where: { clubId, sportId: basketball.id, name: 'Under 14' },
  });
  // Taken on after Under 16, so that Under 16 stays the team the coach pages open with.
  await tx.team.update({
    where: { id: under14.id },
    data: { coachId: coach.id, createdAt: new Date() },
  });
  for (const [teamId, status, rows] of [
    [
      ctx.teamId,
      'READY',
      [
        [0, '18:15', '19:45', 'Attack tactics', 'COURT', 'Indoor Hall 1'],
        [2, '17:00', '18:30', 'Technical skills', 'COURT', 'Indoor Hall 1'],
        [4, '18:15', '19:45', 'Defence and rebounding', 'COURT', 'Indoor Hall 2'],
        [6, '10:00', '11:30', 'Strength and conditioning', 'GYM', 'Club gym'],
      ],
    ],
    // Meets Under 16 in Indoor Hall 1 on Tuesday, which the season page has to flag.
    [
      under14.id,
      'DRAFT',
      [
        [2, '17:00', '18:30', 'Ball handling', 'COURT', 'Indoor Hall 1'],
        [5, '10:00', '11:30', 'Small-sided games', 'COURT', 'Indoor Hall 2'],
      ],
    ],
  ] as const) {
    await tx.trainingPlan.create({
      data: {
        clubId,
        teamId,
        seasonId: season.id,
        status,
        sessions: {
          create: rows.map(([weekday, startsAt, endsAt, title, type, hall]) => ({
            clubId,
            weekday,
            startsAt,
            endsAt,
            title,
            type,
            facilityId: facility(hall),
            coachId: coach.id,
          })),
        },
      },
    });
  }

  // Players of other teams: Assign players to teams, and the doctor's queue.
  const volleyball = await tx.sport.findFirstOrThrow({ where: { clubId, slug: 'volleyball' } });
  const volleyball20 = await tx.team.findFirstOrThrow({
    where: { clubId, sportId: volleyball.id, name: 'Under 20' },
  });
  const swimming = await tx.sport.findFirstOrThrow({ where: { clubId, slug: 'swimming' } });
  const swimming14 = await tx.team.findFirstOrThrow({
    where: { clubId, sportId: swimming.id, name: 'Under 14' },
  });
  const join = (teamId: string, memberId: string) =>
    tx.teamPlayer.create({
      data: { clubId, teamId, memberId, joinedOn: day('2026-09-01') },
    });
  const malak = await ctx.addMember({ no: '204655', name: 'Malak Tamer', born: '2013-04-09' });
  const hana = await ctx.addMember({ no: '204690', name: 'Hana Wael', born: '2008-10-21' });
  const nour = await ctx.addMember({ no: '204691', name: 'Nour Ayman', born: '2007-05-16' });
  const adam = await ctx.addMember({
    no: '204801',
    name: 'Adam Sherif',
    born: '2012-08-02',
    gender: 'MALE',
  });
  const karim = await ctx.addMember({
    no: '204777',
    name: 'Karim Wael',
    born: '2012-02-27',
    gender: 'MALE',
  });
  await join(swimming14.id, malak.id);
  await join(volleyball20.id, hana.id);
  await join(volleyball20.id, nour.id);
  await join(under14.id, adam.id);

  // Karim waits for a place. The club desk entered the request.
  await tx.teamRegistration.create({
    data: {
      clubId,
      teamId: under14.id,
      memberId: karim.id,
      requestedById: admin.userId,
      createdAt: zonedToUtc('2026-12-05', '15:30'),
    },
  });

  for (const [memberId, diagnosis, severity, opened, status] of [
    [nour.id, 'Shoulder strain', 'Moderate', '2026-12-01', 'MEDICAL_HOLD'],
    [adam.id, 'Knee pain after growth spurt', 'Mild', '2026-11-27', 'MEDICAL_HOLD'],
    [malak.id, 'Follow-up after ear infection', 'Mild', '2026-11-25', 'CLEARED'],
  ] as const) {
    await tx.medicalCase.create({
      data: {
        clubId,
        memberId,
        doctorId: doctor.id,
        diagnosis,
        severity,
        createdAt: zonedToUtc(opened, '12:00'),
      },
    });
    await tx.clearance.create({
      data: {
        clubId,
        memberId,
        doctorId: doctor.id,
        status,
        effectiveAt: zonedToUtc(opened, '12:00'),
      },
    });
  }
}
