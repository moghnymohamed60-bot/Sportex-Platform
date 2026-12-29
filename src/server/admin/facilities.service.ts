import {
  type AdminCourt,
  type AdminPlan,
  type AdminTrip,
  type Announcement,
  type PostedNews,
  type PostNewsInput,
  type SaveCourtInput,
  type SavePlanInput,
  type SaveTripInput,
  zonedToUtc,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { findImage } from '@/lib/images';
import { AppError } from '../errors';
import { Clock } from '../clock';
import { lockClub } from '../db/numbering';
import type { Prisma } from '../../generated/mysql/client';
import { NewsService } from '../member/news.service';
import { NotifierService } from '../notifications/notifier.service';
import { isTaken } from '../db/is-taken';
import { Database } from '../db/database';
import { TripsService } from '../trips/trips.service';

type Tx = Prisma.TransactionClient;
const weekdays = [0, 1, 2, 3, 4, 5, 6];
const active = { status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] } } satisfies {
  status: Prisma.EnumBookingStatusFilter;
};
const tripDetails = { tripBookings: { where: active } } as const;
type TripRow = Prisma.TripGetPayload<{ include: typeof tripDetails }>;

/** Courts, membership plans, trips and news: what the club's office sets up for its members. */
export class FacilitiesService {
  constructor(
    private readonly prisma: Database,
    private readonly trips: TripsService,
    private readonly news: NewsService,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  async courts(actor: Actor): Promise<{ items: AdminCourt[] }> {
    return { items: await this.courtList(actor) };
  }

  /** Bookings that were already made keep their price and their hour. */
  async saveCourt(actor: Actor, id: string | null, input: SaveCourtInput): Promise<AdminCourt> {
    const { clubId } = actor;
    checkPhoto(input.imageId);
    const { opensHour, closesHour, ...data } = input;
    const saved = await unique('A court with this name exists.', () =>
      this.prisma.unscoped.$transaction(async (tx) => {
        await lockClub(tx, clubId);
        if (id && !(await tx.court.findFirst({ where: { id, clubId, deletedAt: null } }))) {
          throw new AppError('NOT_FOUND', 'This court does not exist.');
        }
        const court = id
          ? await tx.court.update({ where: { id }, data })
          : await tx.court.create({ data: { ...data, clubId } });
        await tx.courtOpeningHour.deleteMany({ where: { courtId: court.id, clubId } });
        await tx.courtOpeningHour.createMany({
          data: weekdays.map((weekday) => ({
            clubId,
            courtId: court.id,
            weekday,
            opensHour,
            closesHour,
          })),
        });
        await audit(tx, actor, 'COURT_SAVED', 'court', court.id);
        return court.id;
      }),
    );
    const [court] = await this.courtList(actor, saved);
    if (!court) throw new AppError('NOT_FOUND', 'This court does not exist.');
    return court;
  }

  async plans(actor: Actor): Promise<{ items: AdminPlan[] }> {
    const rows = await this.prisma.forClub(actor.clubId).membershipPlan.findMany({
      orderBy: [{ memberType: 'asc' }, { months: 'asc' }, { name: 'asc' }],
    });
    return { items: rows.map(planView) };
  }

  /** Renewals that were already started keep the old price. */
  async savePlan(actor: Actor, id: string | null, input: SavePlanInput): Promise<AdminPlan> {
    const { clubId } = actor;
    const row = await unique('A plan with this name exists.', () =>
      this.prisma.unscoped.$transaction(async (tx) => {
        const old = id && (await tx.membershipPlan.findFirst({ where: { id, clubId } }));
        if (id && !old) throw new AppError('NOT_FOUND', 'This plan does not exist.');
        if (old && (old.memberType !== input.memberType || old.months !== input.months)) {
          // People paid for what the plan was, so only its name and price can change.
          if (await tx.membership.findFirst({ where: { planId: old.id } })) {
            throw new AppError(
              'CONFLICT',
              'Members already use this plan. Add a new plan for another length or type.',
            );
          }
        }
        const plan = id
          ? await tx.membershipPlan.update({ where: { id }, data: input })
          : await tx.membershipPlan.create({ data: { ...input, clubId } });
        await audit(tx, actor, 'PLAN_SAVED', 'membership_plan', plan.id);
        return plan;
      }),
    );
    return planView(row);
  }

  async tripList(actor: Actor): Promise<{ now: string; items: AdminTrip[] }> {
    await this.trips.releaseExpired();
    const rows = await this.prisma.forClub(actor.clubId).trip.findMany({
      where: { deletedAt: null },
      include: tripDetails,
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
    return { now: this.clock.now().toISOString(), items: rows.map(tripView) };
  }

  async saveTrip(actor: Actor, id: string | null, input: SaveTripInput): Promise<AdminTrip> {
    checkPhoto(input.imageId);
    await this.trips.releaseExpired();
    const { clubId } = actor;
    const { startDay, startTime, endDay, endTime, open, ...rest } = input;
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: clubId } });
    const startsAt = zonedToUtc(startDay, startTime, club.timezone);
    const endsAt = zonedToUtc(endDay, endTime, club.timezone);
    if (startsAt <= this.clock.now()) {
      throw new AppError('VALIDATION_FAILED', 'The trip has to start in the future.', {
        startDay: 'in the past',
      });
    }
    const data = {
      ...rest,
      gallery: [2, 3].map((n) => `${rest.imageId}-${n}`).filter((image) => findImage(image)),
      startsAt,
      endsAt,
      status: open ? ('OPEN' as const) : ('DRAFT' as const),
    };
    const saved = await unique('This trip is already in the list for that time.', () =>
      this.prisma.unscoped.$transaction(async (tx) => {
        await lockClub(tx, clubId);
        const old =
          id &&
          (await tx.trip.findFirst({
            where: { id, clubId, deletedAt: null },
            include: tripDetails,
          }));
        if (id && !old) throw noTrip();
        if (old) {
          if (old.status === 'CANCELLED' || old.startsAt <= this.clock.now()) {
            throw new AppError('CONFLICT', 'This trip can no longer be changed.');
          }
          const taken = seats(old);
          if (input.capacity < taken) {
            throw new AppError('CONFLICT', `${taken} seats are already taken.`, {
              capacity: 'below the seats taken',
            });
          }
          if (!open && taken > 0) {
            throw new AppError(
              'CONFLICT',
              'People have seats on this trip. Cancel it to give their money back.',
            );
          }
        }
        const trip = id
          ? await tx.trip.update({ where: { id }, data })
          : await tx.trip.create({ data: { ...data, clubId } });
        await audit(tx, actor, 'TRIP_SAVED', 'trip', trip.id);
        return { id: trip.id, moved: !!old && +old.startsAt !== +startsAt };
      }),
    );
    if (saved.moved) await this.trips.tellMoved(clubId, saved.id);
    return this.trip(actor, saved.id);
  }

  /** Everybody who booked gets all their money back, however close the trip is. */
  async cancelTrip(actor: Actor, id: string): Promise<AdminTrip> {
    const { clubId } = actor;
    await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const trip = await tx.trip.findFirst({ where: { id, clubId, deletedAt: null } });
      if (!trip) throw noTrip();
      if (trip.status === 'CANCELLED') return;
      if (trip.startsAt <= this.clock.now()) {
        throw new AppError('CONFLICT', 'This trip has already left.');
      }
      await tx.trip.update({ where: { id }, data: { status: 'CANCELLED' } });
      await audit(tx, actor, 'TRIP_CANCELLED', 'trip', id);
    });
    // Asking again finishes a cancellation that stopped half way.
    await this.trips.cancelAll(clubId, id);
    return this.trip(actor, id);
  }

  async postNews(actor: Actor, input: PostNewsInput): Promise<PostedNews> {
    checkPhoto(input.imageId);
    const { clubId, userId } = actor;
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: clubId } });
    const { title, body, tag, eventDay, eventTime, eventPlace } = input;
    const now = this.clock.now();
    const row = await this.prisma.forClub(clubId).announcement.create({
      data: {
        clubId,
        authorId: userId,
        title,
        body,
        tag: tag || null,
        imageId: input.imageId,
        eventAt: eventDay && eventTime ? zonedToUtc(eventDay, eventTime, club.timezone) : null,
        eventPlace: eventPlace || null,
        publishedAt: now,
        createdAt: now,
      },
    });
    await audit(this.prisma.unscoped, actor, 'NEWS_POSTED', 'announcement', row.id);
    const told = await this.notifier.sendToMembers({
      clubId,
      type: 'ANNOUNCEMENT',
      title,
      body: body.length > 120 ? `${body.slice(0, 119).trimEnd()}…` : body,
      deepLink: `/news/${row.id}`,
    });
    const news = this.news.view(row);
    return { news, told };
  }

  async removeNews(actor: Actor, id: string): Promise<void> {
    const { count } = await this.prisma.forClub(actor.clubId).announcement.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: this.clock.now() },
    });
    if (count === 0) throw new AppError('NOT_FOUND', 'This announcement does not exist.');
    await audit(this.prisma.unscoped, actor, 'NEWS_REMOVED', 'announcement', id);
  }

  private async trip(actor: Actor, id: string) {
    return tripView(
      await this.prisma
        .forClub(actor.clubId)
        .trip.findFirstOrThrow({ where: { id }, include: tripDetails }),
    );
  }

  private async courtList(actor: Actor, id?: string): Promise<AdminCourt[]> {
    const db = this.prisma.forClub(actor.clubId);
    const [courts, bookings] = await Promise.all([
      db.court.findMany({
        where: { deletedAt: null, ...(id && { id }) },
        include: { courtOpeningHours: true },
        orderBy: [{ sport: 'asc' }, { name: 'asc' }],
      }),
      // On its own, because as a part of the courts it counts through every booking ever made.
      db.booking.groupBy({
        by: ['courtId'],
        where: { ...active, startsAt: { gt: this.clock.now() } },
        _count: true,
      }),
    ]);
    const upcoming = new Map(bookings.map(({ courtId, _count }) => [courtId, _count]));
    return courts.map((court) => courtView(court, upcoming.get(court.id) ?? 0));
  }
}

/** Only photos from the checked list, so that no picture without a licence gets in. */
function checkPhoto(id: string | null) {
  if (id && !findImage(id)) {
    throw new AppError('VALIDATION_FAILED', 'Choose a photo from the list.', {
      imageId: 'unknown',
    });
  }
}

async function unique<T>(message: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save();
  } catch (error) {
    if (isTaken(error)) throw new AppError('CONFLICT', message, { name: 'taken' });
    throw error;
  }
}

const noTrip = () => new AppError('NOT_FOUND', 'This trip does not exist.');
const seats = (trip: TripRow) => trip.tripBookings.reduce((sum, { people }) => sum + people, 0);

function audit(
  tx: Tx,
  { clubId, userId }: Actor,
  action: string,
  entity: string,
  entityId: string,
) {
  return tx.auditLog.create({ data: { clubId, actorId: userId, action, entity, entityId } });
}

const courtView = (
  row: Prisma.CourtGetPayload<{ include: { courtOpeningHours: true } }>,
  upcoming: number,
): AdminCourt => ({
  id: row.id,
  name: row.name,
  sport: row.sport,
  surface: row.surface,
  players: row.players,
  pricePiastres: row.pricePiastres,
  depositPiastres: row.depositPiastres,
  opensHour: Math.min(...row.courtOpeningHours.map(({ opensHour }) => opensHour), 24),
  closesHour: Math.max(...row.courtOpeningHours.map(({ closesHour }) => closesHour), 0),
  isActive: row.isActive,
  imageId: row.imageId,
  upcoming,
});

const planView = (row: Prisma.MembershipPlanGetPayload<object>): AdminPlan => ({
  id: row.id,
  name: row.name,
  memberType: row.memberType,
  months: row.months,
  pricePiastres: row.pricePiastres,
  isActive: row.isActive,
});

const tripView = (row: TripRow): AdminTrip => ({
  id: row.id,
  title: row.title,
  city: row.city,
  summary: row.summary,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
  meetingPoint: row.meetingPoint,
  included: row.included as string[],
  pricePiastres: row.pricePiastres,
  capacity: row.capacity,
  taken: seats(row),
  status: row.status,
  imageId: row.imageId,
});
