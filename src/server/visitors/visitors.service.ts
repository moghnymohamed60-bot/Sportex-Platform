import { randomUUID } from 'node:crypto';
import {
  addDays,
  todayIn,
  visitDays,
  zonedToUtc,
  type CreateVisitorInput,
  type DenyVisitorInput,
  type ErrorCode,
  type GateEntry,
  type GateVisit,
  type ReviewInput,
  type Visitor,
  type VisitorList,
  type VisitorReview,
  type VisitorReviewQuery,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import { lockClub, nextReference } from '../db/numbering';
import type { Config } from '../config';
import type { Prisma } from '../../generated/mysql/client';
import { isoDay, MemberContext } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';
import { Database } from '../db/database';
import { hashCode, normaliseCode, passCode } from './pass-code';
import { coveredUntil, gateProblem, visitStatus } from './visitor-rules';

const details = {
  visitorPass: true,
  member: { include: { memberships: { where: { status: 'ACTIVE' } } } },
} as const satisfies Prisma.VisitorInviteInclude;
type Invite = Prisma.VisitorInviteGetPayload<{ include: typeof details }>;

const refusals: Partial<Record<ErrorCode, string>> = {
  PASS_CANCELLED: 'The member cancelled this invitation.',
  PASS_USED: 'This pass was already used.',
  PASS_WRONG_DAY: 'This pass is for another day.',
};

export class VisitorsService {
  constructor(
    private readonly config: Config,
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  /** What the form needs, and the invitations that are still ahead. */
  async list(actor: Actor): Promise<VisitorList> {
    const now = this.clock.now();
    const { db, club, member } = await this.context.load(actor);
    const today = todayIn(club.timezone, now);
    const [invites, periods] = await Promise.all([
      db.visitorInvite.findMany({
        where: { memberId: member.id, visitDate: { gte: new Date(today) } },
        include: details,
        orderBy: [{ visitDate: 'asc' }, { id: 'desc' }],
        take: 50,
      }),
      db.membership.findMany({ where: { memberId: member.id, status: 'ACTIVE' } }),
    ]);
    return {
      now: now.toISOString(),
      firstDay: addDays(today, 1),
      lastDay: addDays(today, visitDays),
      memberUntil: coveredUntil(periods.map(period), today),
      items: invites.map((invite) => this.view(invite, today)),
    };
  }

  async create(actor: Actor, input: CreateVisitorInput): Promise<Visitor> {
    const { db, club, member } = await this.context.load(actor);
    const { clubId } = actor;
    const now = this.clock.now();
    const today = todayIn(club.timezone, now);
    if (input.visitDate <= today || input.visitDate > addDays(today, visitDays)) {
      throw new AppError('VALIDATION_FAILED', 'Choose a day in the next two weeks.', {
        visitDate: 'out of range',
      });
    }
    if (input.birthDate > today || input.birthDate < '1900-01-01') {
      throw new AppError('VALIDATION_FAILED', 'Check the date of birth.', {
        birthDate: 'not possible',
      });
    }
    const periods = await db.membership.findMany({
      where: { memberId: member.id, status: 'ACTIVE' },
    });
    if (!coveredUntil(periods.map(period), input.visitDate)) {
      throw new AppError(
        'MEMBERSHIP_INACTIVE',
        'Your membership does not cover this day. Renew it to invite a visitor.',
      );
    }
    const visitDate = new Date(input.visitDate);
    const invite = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const same = await tx.visitorInvite.findFirst({
        where: {
          clubId,
          memberId: member.id,
          visitorName: input.name,
          visitorBirthDate: new Date(input.birthDate),
          visitDate,
          status: { in: ['PENDING', 'APPROVED'] },
        },
      });
      if (same) {
        throw new AppError('CONFLICT', 'You already invited this person for this day.');
      }
      const prefix = `VIS-${today.slice(2, 7).replace('-', '')}-`;
      const last = await tx.visitorInvite.findFirst({
        where: { clubId, reference: { startsWith: prefix } },
        orderBy: { reference: 'desc' },
      });
      return tx.visitorInvite.create({
        data: {
          clubId,
          memberId: member.id,
          reference: nextReference(prefix, last?.reference),
          visitorName: input.name,
          visitorNameAr: input.nameAr ?? null,
          visitorBirthDate: new Date(input.birthDate),
          visitorPhone: input.phone ?? null,
          visitDate,
          createdAt: now,
        },
      });
    });
    await this.tell(actor, invite, 'Visitor request sent', 'The club is checking the date');
    await this.notifier.sendToAdmins({
      clubId,
      type: 'VISITOR',
      title: 'New visitor request',
      body: `${member.fullName} invites ${input.name} for ${visitLabel(input.visitDate)}`,
      deepLink: '/admin/visitors',
    });
    return this.get(actor, invite.id);
  }

  async get(actor: Actor, id: string): Promise<Visitor> {
    const { invite, today } = await this.own(actor, id);
    return this.view(invite, today);
  }

  async cancel(actor: Actor, id: string): Promise<Visitor> {
    const { invite, today } = await this.own(actor, id);
    if (invite.status === 'CANCELLED') return this.view(invite, today);
    const open =
      isoDay(invite.visitDate) >= today && (await this.close({ id, clubId: actor.clubId }));
    if (!open) throw new AppError('CONFLICT', 'This invitation can no longer be cancelled.');
    await this.tell(
      actor,
      invite,
      'Visitor invitation cancelled',
      visitLabel(isoDay(invite.visitDate)),
    );
    return this.get(actor, id);
  }

  /** Used when an account closes. */
  async cancelUpcoming(actor: Actor): Promise<void> {
    const { member } = await this.context.load(actor);
    await this.close({ memberId: member.id, clubId: actor.clubId });
  }

  async reviews(actor: Actor, { status, cursor, limit }: VisitorReviewQuery) {
    const today = await this.today(actor.clubId);
    const rows = await this.prisma.forClub(actor.clubId).visitorInvite.findMany({
      where: {
        status,
        // A day that has passed needs no answer any more.
        ...(status === 'PENDING' && { visitDate: { gte: new Date(today) } }),
      },
      include: details,
      orderBy: [{ visitDate: status === 'PENDING' ? 'asc' : 'desc' }, { id: 'asc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    return {
      items: rows.slice(0, limit).map((row) => reviewView(row, today)),
      next: rows.length > limit ? (rows[limit - 1]?.id ?? null) : null,
    };
  }

  async review(actor: Actor, id: string, { approve, note }: ReviewInput): Promise<VisitorReview> {
    const { clubId } = actor;
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: clubId } });
    const today = todayIn(club.timezone, this.clock.now());
    const db = this.prisma.forClub(clubId);
    const invite = await db.visitorInvite.findFirst({ where: { id }, include: details });
    if (!invite) throw notFound();
    const visitDay = isoDay(invite.visitDate);
    if (approve && visitDay < today) {
      throw new AppError('CONFLICT', 'The day of this visit has passed.');
    }
    if (approve && !coveredUntil(invite.member.memberships.map(period), visitDay)) {
      throw new AppError('MEMBERSHIP_INACTIVE', 'The membership does not cover this day.');
    }
    await this.prisma.unscoped.$transaction(async (tx) => {
      const { count } = await tx.visitorInvite.updateMany({
        where: { id, clubId, status: 'PENDING' },
        data: {
          status: approve ? 'APPROVED' : 'REJECTED',
          reviewerId: actor.userId,
          reviewedAt: this.clock.now(),
          reviewNote: note ?? null,
        },
      });
      if (count === 0) throw new AppError('CONFLICT', 'This request was already answered.');
      if (approve) {
        const passId = randomUUID();
        await tx.visitorPass.create({
          data: {
            id: passId,
            clubId,
            inviteId: id,
            qrTokenHash: hashCode(this.code(passId, visitDay)),
            expiresAt: zonedToUtc(addDays(visitDay, 1), '00:00', club.timezone),
          },
        });
      }
      await this.audit(tx, actor, approve ? 'VISITOR_APPROVED' : 'VISITOR_REJECTED', id);
    });
    if (invite.member.userId) {
      await this.notifier.send({
        clubId,
        userId: invite.member.userId,
        type: 'VISITOR',
        title: approve ? 'Visitor invitation confirmed' : 'Visit date not approved',
        body: approve
          ? `${invite.visitorName} can visit on ${visitLabel(visitDay)}. Tap to open the QR pass`
          : `${invite.visitorName}, ${visitLabel(visitDay)}. ${note ?? ''}`.trim(),
        deepLink: approve ? `/visitors/${id}/pass` : `/visitors/${id}`,
      });
    }
    return reviewView(
      await db.visitorInvite.findFirstOrThrow({ where: { id }, include: details }),
      today,
    );
  }

  /** The gate reads a code. Nothing is used up yet. */
  async check(actor: Actor, text: string): Promise<GateVisit> {
    const { invite } = await this.atGate(actor, text);
    return gateView(invite, null);
  }

  /** Lets the visitor in. The pass works once, also when two gates scan it at the same moment. */
  async enter(actor: Actor, text: string): Promise<GateVisit> {
    const { invite, pass } = await this.atGate(actor, text);
    const now = this.clock.now();
    await this.prisma.unscoped.$transaction(async (tx) => {
      const { count } = await tx.visitorInvite.updateMany({
        where: { id: invite.id, clubId: actor.clubId, status: 'APPROVED' },
        data: { status: 'COMPLETED' },
      });
      if (count === 0) throw refusal('PASS_USED');
      await tx.visitorPass.update({
        where: { id: pass.id },
        data: { scannedAt: now, scannedById: actor.userId },
      });
      await this.audit(tx, actor, 'VISITOR_ENTERED', invite.id);
    });
    if (invite.member.userId) {
      await this.notifier.send({
        clubId: actor.clubId,
        userId: invite.member.userId,
        type: 'VISITOR',
        title: 'Your visitor has arrived',
        body: `${invite.visitorName} entered the club`,
        deepLink: `/visitors/${invite.id}`,
      });
    }
    return gateView(invite, now);
  }

  /** Turned away at the gate, for example because the ID did not match. The pass stays valid. */
  async deny(actor: Actor, { code, reason }: DenyVisitorInput): Promise<void> {
    const { invite } = await this.passOf(actor, code);
    await this.audit(this.prisma.unscoped, actor, 'VISITOR_DENIED', invite.id, { reason });
  }

  /** The last people at the gate, let in or not. */
  async entries(actor: Actor): Promise<{ items: GateEntry[] }> {
    const db = this.prisma.forClub(actor.clubId);
    const logs = await db.auditLog.findMany({
      where: { entity: 'visitor_invite', action: { in: ['VISITOR_ENTERED', 'VISITOR_DENIED'] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
    });
    const invites = await db.visitorInvite.findMany({
      where: { id: { in: logs.map(({ entityId }) => entityId as string) } },
      include: { member: true },
    });
    return {
      items: logs.flatMap(({ id, action, entityId, createdAt, detail }) => {
        const invite = invites.find((one) => one.id === entityId);
        if (!invite) return [];
        return {
          id,
          at: createdAt.toISOString(),
          visitor: invite.visitorName,
          host: invite.member.fullName,
          admitted: action === 'VISITOR_ENTERED',
          reason: (detail as { reason?: string } | null)?.reason ?? null,
        };
      }),
    };
  }

  /** For the page behind the shared link. Null when the pass can't be used any more. */
  async shared(text: string) {
    const code = normaliseCode(text);
    const pass =
      code &&
      (await this.prisma.unscoped.visitorPass.findUnique({
        where: { qrTokenHash: hashCode(code) },
        include: { club: true, invite: { include: { member: true } } },
      }));
    if (!pass || pass.revokedAt || pass.scannedAt || pass.expiresAt <= this.clock.now()) {
      return null;
    }
    const { invite, club } = pass;
    return {
      code,
      club: club.name,
      name: invite.visitorName,
      nameAr: invite.visitorNameAr,
      visitDay: isoDay(invite.visitDate),
      invitedBy: invite.member.fullName,
    };
  }

  private async atGate(actor: Actor, text: string) {
    const { pass, visitDay } = await this.passOf(actor, text);
    const problem = gateProblem({ ...pass, visitDay }, await this.today(actor.clubId));
    if (problem) throw refusal(problem);
    return { invite: pass.invite, pass };
  }

  private async passOf(actor: Actor, text: string) {
    const code = normaliseCode(text);
    const pass =
      code &&
      (await this.prisma.forClub(actor.clubId).visitorPass.findFirst({
        where: { qrTokenHash: hashCode(code) },
        include: { invite: { include: { member: true } } },
      }));
    const visitDay = pass ? isoDay(pass.invite.visitDate) : '';
    if (!pass || code !== this.code(pass.id, visitDay)) {
      throw new AppError('PASS_INVALID', 'This is not a visitor pass of this club.');
    }
    return { invite: pass.invite, pass, visitDay };
  }

  /** Ends open invitations and their passes. False when there were none. */
  private close(where: Prisma.VisitorInviteWhereInput & { clubId: string }): Promise<boolean> {
    return this.prisma.unscoped.$transaction(async (tx) => {
      const open = await tx.visitorInvite.findMany({
        where: { ...where, status: { in: ['PENDING', 'APPROVED'] } },
        select: { id: true },
      });
      let closed = 0;
      for (const { id } of open) {
        // The status is checked again, so a visitor who enters at this moment stays entered.
        const { count } = await tx.visitorInvite.updateMany({
          where: { id, status: { in: ['PENDING', 'APPROVED'] } },
          data: { status: 'CANCELLED' },
        });
        if (count === 0) continue;
        closed += 1;
        await tx.visitorPass.updateMany({
          where: { inviteId: id },
          data: { revokedAt: this.clock.now() },
        });
      }
      return closed > 0;
    });
  }

  private async own(actor: Actor, id: string) {
    const { db, club, member } = await this.context.load(actor);
    const invite = await db.visitorInvite.findFirst({
      where: { id, memberId: member.id },
      include: details,
    });
    if (!invite) throw notFound();
    return { invite, today: todayIn(club.timezone, this.clock.now()) };
  }

  private view(invite: Invite, today: string): Visitor {
    const visible = reviewView(invite, today);
    const pass = visible.status === 'APPROVED' ? invite.visitorPass : null;
    const code = pass ? this.code(pass.id, visible.visitDate) : null;
    return {
      ...visible,
      pass: code ? { code, shareUrl: `${this.config.APP_URL}/api/v1/visitor-pass/${code}` } : null,
    };
  }

  private code(passId: string, visitDay: string) {
    return passCode(this.config.APP_SECRET, passId, visitDay);
  }

  private tell(
    actor: Actor,
    invite: { id: string; visitorName: string },
    title: string,
    body: string,
  ) {
    return this.notifier.send({
      clubId: actor.clubId,
      userId: actor.userId,
      type: 'VISITOR',
      title,
      body: `${invite.visitorName}. ${body}`,
      deepLink: `/visitors/${invite.id}`,
    });
  }

  private audit(
    tx: Prisma.TransactionClient,
    { clubId, userId }: Actor,
    action: string,
    entityId: string,
    detail?: Prisma.InputJsonValue,
  ) {
    return tx.auditLog.create({
      data: {
        clubId,
        actorId: userId,
        action,
        entity: 'visitor_invite',
        entityId,
        detail,
        createdAt: this.clock.now(),
      },
    });
  }

  private async today(clubId: string) {
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: clubId } });
    return todayIn(club.timezone, this.clock.now());
  }
}

const notFound = () => new AppError('NOT_FOUND', 'This invitation does not exist.');
const refusal = (code: ErrorCode) => new AppError(code, refusals[code] ?? '');
const period = ({ startsOn, endsOn }: { startsOn: Date; endsOn: Date }) => ({
  startsOn: isoDay(startsOn),
  endsOn: isoDay(endsOn),
});

/** "Wednesday, 16 December" */
export const visitLabel = (day: string) =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
    .format(new Date(day))
    .replace(/^(\w+),? /, '$1, ');

function reviewView(invite: Invite, today: string): VisitorReview {
  const visitDate = isoDay(invite.visitDate);
  const status = visitStatus({ status: invite.status, visitDay: visitDate }, today);
  return {
    id: invite.id,
    reference: invite.reference,
    name: invite.visitorName,
    nameAr: invite.visitorNameAr,
    birthDate: isoDay(invite.visitorBirthDate),
    phone: invite.visitorPhone,
    visitDate,
    status,
    answered: invite.reviewedAt !== null,
    reviewNote: invite.reviewNote,
    invitedBy: {
      fullName: invite.member.fullName,
      memberNo: invite.member.membershipNo,
      memberUntil: coveredUntil(invite.member.memberships.map(period), visitDate),
    },
    canCancel: status === 'PENDING' || status === 'APPROVED',
  };
}

function gateView(
  invite: Prisma.VisitorInviteGetPayload<{ include: { member: true } }>,
  enteredAt: Date | null,
): GateVisit {
  return {
    reference: invite.reference,
    name: invite.visitorName,
    nameAr: invite.visitorNameAr,
    birthDate: isoDay(invite.visitorBirthDate),
    visitDate: isoDay(invite.visitDate),
    invitedBy: { fullName: invite.member.fullName, memberNo: invite.member.membershipNo },
    enteredAt: enteredAt && enteredAt.toISOString(),
  };
}
