import {
  addDays,
  type AdminOverview,
  type DeskRenewal,
  shortTeamName,
  todayIn,
  zonedToUtc,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import type { Prisma } from '../../generated/mysql/client';
import { isoDay } from '../member/member-context';
import { Database } from '../db/database';
import { visitLabel } from '../visitors/visitors.service';

const shown = 6;
const oldest = { orderBy: { createdAt: 'asc' } } as const;
const atDesk = {
  method: 'AT_CLUB',
  status: 'PENDING',
  renewal: { completedAt: null },
} as const satisfies Prisma.PaymentWhereInput;

/** What waits for the club's office. */
export class OverviewService {
  constructor(
    private readonly prisma: Database,
    private readonly clock: Clock,
  ) {}

  async overview(actor: Actor): Promise<AdminOverview> {
    const db = this.prisma.forClub(actor.clubId);
    const now = this.clock.now();
    const [club, admin] = await Promise.all([
      this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: actor.clubId } }),
      db.staff.findFirst({ where: { userId: actor.userId, deletedAt: null } }),
    ]);
    const today = todayIn(club.timezone, now);
    const day = new Date(today);
    const during = {
      gte: zonedToUtc(today, '00:00', club.timezone),
      lt: zonedToUtc(addDays(today, 1), '00:00', club.timezone),
    };
    const pending = { status: 'PENDING' as const };
    // A day that has passed needs no answer any more.
    const visits = { ...pending, visitDate: { gte: day } };
    const [
      activeMembers,
      registrationCount,
      visitorCount,
      switchCount,
      renewalCount,
      registrations,
      visitors,
      switches,
      renewals,
      sessions,
      events,
      trips,
    ] = await Promise.all([
      db.member.count({
        where: {
          deletedAt: null,
          memberships: {
            some: { status: 'ACTIVE', startsOn: { lte: day }, endsOn: { gte: day } },
          },
        },
      }),
      db.teamRegistration.count({ where: pending }),
      db.visitorInvite.count({ where: visits }),
      db.membershipSwitchRequest.count({ where: pending }),
      db.payment.count({ where: atDesk }),
      db.teamRegistration.findMany({
        where: pending,
        include: { member: true, team: { include: { sport: true } } },
        ...oldest,
        take: shown,
      }),
      db.visitorInvite.findMany({
        where: visits,
        include: { member: true },
        ...oldest,
        take: shown,
      }),
      db.membershipSwitchRequest.findMany({
        where: pending,
        include: { member: true },
        ...oldest,
        take: shown,
      }),
      db.payment.findMany({ where: atDesk, include: { member: true }, ...oldest, take: shown }),
      db.session.findMany({
        where: { startsAt: during, deletedAt: null, type: { not: 'REST' } },
        include: { team: { include: { sport: true } } },
      }),
      db.announcement.findMany({ where: { eventAt: during, deletedAt: null } }),
      db.trip.findMany({ where: { startsAt: during, status: 'OPEN', deletedAt: null } }),
    ]);
    const requests: AdminOverview['requests'] = [
      ...registrations.map(({ id, member, team, createdAt }) => ({
        id,
        kind: 'REGISTRATION' as const,
        title: `${team.sport.name} ${shortTeamName(team.name)}`,
        from: member.fullName,
        at: createdAt.toISOString(),
      })),
      ...visitors.map(({ id, member, visitorName, visitDate, createdAt }) => ({
        id,
        kind: 'VISITOR' as const,
        title: `${visitorName}, ${visitLabel(isoDay(visitDate))}`,
        from: member.fullName,
        at: createdAt.toISOString(),
      })),
      ...switches.map(({ id, member, reference, createdAt }) => ({
        id,
        kind: 'SWITCH' as const,
        title: reference,
        from: member.fullName,
        at: createdAt.toISOString(),
      })),
      ...renewals.map(({ renewalId, description, member, createdAt }) => ({
        id: renewalId as string,
        kind: 'RENEWAL' as const,
        title: description,
        from: member.fullName,
        at: createdAt.toISOString(),
      })),
    ];
    const agenda: AdminOverview['today'] = [
      ...sessions.map(({ id, startsAt, title, location, team }) => ({
        id,
        at: startsAt.toISOString(),
        title: `${team.sport.name} ${shortTeamName(team.name)}: ${title}`,
        place: location,
      })),
      ...events.map(({ id, eventAt, title, eventPlace }) => ({
        id,
        at: (eventAt as Date).toISOString(),
        title,
        place: eventPlace,
      })),
      ...trips.map(({ id, startsAt, title, meetingPoint }) => ({
        id,
        at: startsAt.toISOString(),
        title,
        place: meetingPoint,
      })),
    ];
    return {
      now: now.toISOString(),
      admin: { fullName: admin?.fullName ?? '', staffNo: admin?.staffNo ?? '' },
      activeMembers,
      waiting: {
        REGISTRATION: registrationCount,
        VISITOR: visitorCount,
        SWITCH: switchCount,
        RENEWAL: renewalCount,
      },
      requests: requests.sort((a, b) => a.at.localeCompare(b.at)).slice(0, shown),
      today: agenda.sort((a, b) => a.at.localeCompare(b.at)),
    };
  }

  /** Renewals that a member said they would pay for at the club. */
  async renewals(actor: Actor): Promise<{ items: DeskRenewal[] }> {
    const db = this.prisma.forClub(actor.clubId);
    const payments = await db.payment.findMany({
      where: atDesk,
      include: {
        member: true,
        renewal: {
          include: {
            memberships: {
              include: {
                plan: true,
                member: {
                  include: { memberships: { where: { status: 'ACTIVE' } } },
                },
              },
            },
          },
        },
      },
      ...oldest,
      take: 200,
    });
    return {
      items: payments.map(({ member, renewal, amountPiastres, createdAt, renewalId }) => ({
        id: renewalId as string,
        paidBy: member.fullName,
        memberNo: member.membershipNo,
        people: (renewal?.memberships ?? []).map(({ member: person, plan }) => ({
          fullName: person.fullName,
          type: person.type,
          plan: plan.name,
          endsOn:
            person.memberships
              .map(({ endsOn }) => isoDay(endsOn))
              .sort()
              .at(-1) ?? null,
        })),
        amountPiastres,
        requestedAt: createdAt.toISOString(),
      })),
    };
  }
}
