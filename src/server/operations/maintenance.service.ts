import { todayIn, zonedToUtc, type AdminFacilities, type ScheduleMaintenanceInput } from '@/shared';
import type { Actor } from '../auth/actor';
import { BookingsService } from '../bookings/bookings.service';
import { Clock } from '../clock';
import { dayText, timeText } from '../coach/text';
import { Database } from '../db/database';
import { lockClub } from '../db/numbering';
import { AppError } from '../errors';

const noWindow = () => new AppError('NOT_FOUND', 'This maintenance does not exist.');

/** Bookings that the club's office looks at, and the times a place is closed for work. */
export class MaintenanceService {
  constructor(
    private readonly prisma: Database,
    private readonly bookings: BookingsService,
    private readonly clock: Clock,
  ) {}

  async page(actor: Actor): Promise<AdminFacilities> {
    await this.bookings.releaseExpired();
    const db = this.prisma.forClub(actor.clubId);
    const now = this.clock.now();
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({
      where: { id: actor.clubId },
    });
    const [courts, facilities, bookings, windows] = await Promise.all([
      db.court.findMany({ where: { deletedAt: null }, orderBy: { name: 'asc' } }),
      db.facility.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      db.booking.findMany({
        where: { status: 'CONFIRMED', endsAt: { gt: now } },
        include: { court: true, member: true },
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        take: 100,
      }),
      db.maintenanceWindow.findMany({
        where: { cancelledAt: null, endsAt: { gt: now } },
        include: { court: true, facility: true },
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        take: 100,
      }),
    ]);
    return {
      now: now.toISOString(),
      today: todayIn(club.timezone, now),
      places: [
        ...courts.map(({ id, name }) => ({ id, name, kind: 'COURT' as const })),
        ...facilities.map(({ id, name }) => ({ id, name, kind: 'FACILITY' as const })),
      ],
      bookings: bookings.map((row) => ({
        id: row.id,
        court: row.court.name,
        member: row.member.fullName,
        memberNo: row.member.membershipNo,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        depositPiastres: row.depositPiastres,
        restPiastres: row.pricePiastres - row.depositPiastres,
        reviewed: !!row.reviewedAt,
      })),
      maintenance: windows.map((row) => ({
        id: row.id,
        place: row.court?.name ?? row.facility?.name ?? '',
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        details: row.details,
      })),
    };
  }

  /** The payment already confirmed the booking. This only takes it off the list of new ones. */
  async markSeen(actor: Actor, id: string): Promise<void> {
    const { count } = await this.prisma.forClub(actor.clubId).booking.updateMany({
      where: { id, status: 'CONFIRMED' },
      data: { reviewedAt: this.clock.now(), reviewerId: actor.userId },
    });
    if (!count) throw new AppError('NOT_FOUND', 'This booking does not exist.');
  }

  async schedule(actor: Actor, input: ScheduleMaintenanceInput): Promise<{ id: string }> {
    await this.bookings.releaseExpired();
    const { clubId, userId } = actor;
    const db = this.prisma.forClub(clubId);
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: clubId } });
    const zone = club.timezone;
    const startsAt = zonedToUtc(input.day, input.from, zone);
    const endsAt = zonedToUtc(input.day, input.to, zone);
    if (startsAt <= this.clock.now()) {
      throw new AppError('VALIDATION_FAILED', 'Choose a time that is still to come.', {
        day: 'Choose a time that is still to come.',
      });
    }
    const [court, facility] = await Promise.all([
      db.court.findFirst({ where: { id: input.placeId, deletedAt: null } }),
      db.facility.findFirst({ where: { id: input.placeId, isActive: true } }),
    ]);
    const place = court ?? facility;
    if (!place) {
      throw new AppError('VALIDATION_FAILED', 'Choose a place from the list.', {
        placeId: 'Choose a place from the list.',
      });
    }
    const where = court ? { courtId: court.id } : { facilityId: place.id };
    const during = { startsAt: { lt: endsAt }, endsAt: { gt: startsAt } };
    const id = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const [booking, session, other] = await Promise.all([
        court &&
          tx.booking.findFirst({
            where: {
              clubId,
              courtId: court.id,
              status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
              ...during,
            },
            orderBy: { startsAt: 'asc' },
          }),
        court
          ? null
          : tx.session.findFirst({
              where: { clubId, facilityId: place.id, deletedAt: null, ...during },
              orderBy: { startsAt: 'asc' },
            }),
        tx.maintenanceWindow.findFirst({
          where: { clubId, cancelledAt: null, ...where, ...during },
        }),
      ]);
      const clash = booking ?? session ?? other;
      if (clash) {
        const what = booking
          ? 'A member booked'
          : session
            ? 'A team trains in'
            : 'Work is planned in';
        const message = `${what} ${place.name} on ${dayText(clash.startsAt, zone)} at ${timeText(clash.startsAt, zone)}.`;
        throw new AppError('CONFLICT', message, { from: message });
      }
      const row = await tx.maintenanceWindow.create({
        data: {
          clubId,
          ...where,
          createdById: userId,
          startsAt,
          endsAt,
          details: input.details,
        },
      });
      await tx.auditLog.create({
        data: {
          clubId,
          actorId: userId,
          action: 'MAINTENANCE_PLANNED',
          entity: 'maintenance_window',
          entityId: row.id,
        },
      });
      return row.id;
    });
    return { id };
  }

  async cancel(actor: Actor, id: string): Promise<void> {
    const { clubId, userId } = actor;
    const { count } = await this.prisma.forClub(clubId).maintenanceWindow.updateMany({
      where: { id, cancelledAt: null },
      data: { cancelledAt: this.clock.now() },
    });
    if (!count) throw noWindow();
    await this.prisma.unscoped.auditLog.create({
      data: {
        clubId,
        actorId: userId,
        action: 'MAINTENANCE_CANCELLED',
        entity: 'maintenance_window',
        entityId: id,
      },
    });
  }
}
