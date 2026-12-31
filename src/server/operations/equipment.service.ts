import {
  todayIn,
  type AdminEquipment,
  type CoachEquipment,
  type RequestEquipmentInput,
  type SaveEquipmentInput,
} from '@/shared';
import type { EquipmentRequest, Prisma } from '../../generated/mysql/client';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { CoachContext } from '../coach/coach-context';
import { dayText } from '../coach/text';
import { Database } from '../db/database';
import { isTaken } from '../db/is-taken';
import { lockClub, nextReference } from '../db/numbering';
import { AppError } from '../errors';
import { isoDay } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';

type Tx = Prisma.TransactionClient;
const LAST = 50;

const view = (row: EquipmentRequest & { item: { name: string } }) => ({
  id: row.id,
  itemId: row.itemId,
  item: row.item.name,
  quantity: row.quantity,
  neededOn: isoDay(row.neededOn),
  priority: row.priority,
  note: row.note,
  status: row.status,
  reviewNote: row.reviewNote,
  createdAt: row.createdAt.toISOString(),
});

/** What the teams train with: coaches ask for it, and the club's office hands it out. */
export class EquipmentService {
  constructor(
    private readonly prisma: Database,
    private readonly coaches: CoachContext,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  async forCoach(actor: Actor): Promise<CoachEquipment> {
    const { db, coach, now, today } = await this.coaches.load(actor);
    const [items, requests] = await Promise.all([
      db.equipmentItem.findMany({ orderBy: { name: 'asc' } }),
      db.equipmentRequest.findMany({
        where: { coachId: coach.id },
        include: { item: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: LAST,
      }),
    ]);
    return {
      now: now.toISOString(),
      today,
      items: items.map(({ id, name, total, inUse }) => ({ id, name, available: total - inUse })),
      requests: requests.map(view),
    };
  }

  async request(actor: Actor, input: RequestEquipmentInput): Promise<CoachEquipment> {
    const { db, coach, now, today } = await this.coaches.load(actor);
    const { clubId } = actor;
    if (input.neededOn < today) {
      const message = 'Choose today or a later day.';
      throw new AppError('VALIDATION_FAILED', message, { neededOn: message });
    }
    const item = await db.equipmentItem.findFirst({ where: { id: input.itemId } });
    if (!item) throw new AppError('NOT_FOUND', 'This item is not in the list.');
    const row = await this.prisma.unscoped.$transaction(async (tx) => {
      // One after the other, so that a double click makes one request.
      await lockClub(tx, clubId);
      const same = await tx.equipmentRequest.findFirst({
        where: { clubId, coachId: coach.id, itemId: item.id, status: 'WAITING' },
      });
      if (same) {
        throw new AppError(
          'CONFLICT',
          'You already have a request for this item that waits for an answer.',
        );
      }
      return tx.equipmentRequest.create({
        data: {
          clubId,
          coachId: coach.id,
          ...input,
          note: input.note || null,
          neededOn: new Date(`${input.neededOn}T00:00:00Z`),
          createdAt: now,
        },
      });
    });
    await this.notifier.sendToAdmins({
      clubId,
      type: 'BOOKING',
      title: `${input.priority === 'URGENT' ? 'Urgent equipment' : 'Equipment'} request`,
      body: `${coach.fullName}: ${row.quantity} × ${item.name}, needed ${dayText(row.neededOn, 'UTC')}`,
      deepLink: '/admin/equipment',
    });
    return this.forCoach(actor);
  }

  async cancel(actor: Actor, id: string): Promise<CoachEquipment> {
    const { db, coach } = await this.coaches.load(actor);
    const { count } = await db.equipmentRequest.updateMany({
      where: { id, coachId: coach.id, status: 'WAITING' },
      data: { status: 'CANCELLED' },
    });
    if (!count) throw new AppError('CONFLICT', 'The club has already answered this request.');
    return this.forCoach(actor);
  }

  async forAdmin(actor: Actor): Promise<AdminEquipment> {
    const db = this.prisma.forClub(actor.clubId);
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: actor.clubId } });
    const include = {
      item: true,
      purchaseOrder: true,
      coach: {
        select: {
          fullName: true,
          teams: {
            where: { deletedAt: null },
            select: { name: true, sport: { select: { name: true } } },
            orderBy: { createdAt: 'asc' },
            take: 1,
          },
        },
      },
    } satisfies Prisma.EquipmentRequestInclude;
    const [items, open, rest] = await Promise.all([
      db.equipmentItem.findMany({ orderBy: { name: 'asc' } }),
      db.equipmentRequest.findMany({
        where: { status: { in: ['WAITING', 'ORDERED'] } },
        include,
        orderBy: [{ neededOn: 'asc' }, { id: 'asc' }],
      }),
      db.equipmentRequest.findMany({
        where: { status: { in: ['CONFIRMED', 'REJECTED'] } },
        include,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: LAST,
      }),
    ]);
    const now = this.clock.now();
    const ordered = open.filter(({ status }) => status === 'ORDERED');
    return {
      now: now.toISOString(),
      today: todayIn(club.timezone, now),
      items: items.map((item) => {
        const available = item.total - item.inUse;
        return {
          id: item.id,
          name: item.name,
          imageId: item.imageId,
          total: item.total,
          inUse: item.inUse,
          available,
          lowLevel: item.lowLevel,
          low: available <= item.lowLevel,
        };
      }),
      requests: [...open.filter((row) => !ordered.includes(row)), ...ordered, ...rest].map(
        (row) => {
          const [team] = row.coach.teams;
          return {
            ...view(row),
            coach: row.coach.fullName,
            team: team ? `${team.sport.name} ${team.name}` : null,
            available: row.item.total - row.item.inUse,
            order: row.purchaseOrder && {
              reference: row.purchaseOrder.reference,
              quantity: row.purchaseOrder.quantity,
              receivedAt: row.purchaseOrder.receivedAt?.toISOString() ?? null,
            },
          };
        },
      ),
    };
  }

  /** Hands the items out of the store. */
  async confirm(actor: Actor, id: string): Promise<AdminEquipment> {
    const row = await this.answer(actor, id, ['WAITING'], async (tx, request) => {
      await this.handOut(tx, actor, request);
    });
    await this.tellCoach(
      row,
      'confirmed',
      `${row.quantity} × ${row.item.name} is reserved for you`,
    );
    return this.forAdmin(actor);
  }

  /** Not enough in the store: writes a purchase order. */
  async order(actor: Actor, id: string, quantity: number): Promise<AdminEquipment> {
    const { clubId, userId } = actor;
    const row = await this.answer(actor, id, ['WAITING'], async (tx, request) => {
      const missing = request.quantity - (request.item.total - request.item.inUse);
      if (quantity < missing) {
        const message = `At least ${missing} are missing.`;
        throw new AppError('VALIDATION_FAILED', message, { quantity: message });
      }
      const prefix = `PO-${this.clock.now().getUTCFullYear()}-`;
      const last = await tx.purchaseOrder.findFirst({
        where: { clubId, reference: { startsWith: prefix } },
        orderBy: { reference: 'desc' },
      });
      await tx.purchaseOrder.create({
        data: {
          clubId,
          requestId: request.id,
          createdById: userId,
          reference: nextReference(prefix, last?.reference),
          quantity,
        },
      });
      return { status: 'ORDERED' };
    });
    await this.tellCoach(row, 'ordered', `${row.item.name}: the club has ordered more`);
    return this.forAdmin(actor);
  }

  /** The order arrived: the store grows, and the coach gets what they asked for. */
  async receive(actor: Actor, id: string): Promise<AdminEquipment> {
    const { clubId } = actor;
    const row = await this.answer(actor, id, ['ORDERED'], async (tx, request) => {
      const order = await tx.purchaseOrder.update({
        where: { requestId: request.id, clubId },
        data: { receivedAt: this.clock.now() },
      });
      const item = await tx.equipmentItem.update({
        where: { id: request.itemId, clubId },
        data: { total: { increment: order.quantity } },
      });
      await this.handOut(tx, actor, { ...request, item });
    });
    await this.tellCoach(
      row,
      'confirmed',
      `${row.quantity} × ${row.item.name} is reserved for you`,
    );
    return this.forAdmin(actor);
  }

  async reject(actor: Actor, id: string, reason: string): Promise<AdminEquipment> {
    const row = await this.answer(actor, id, ['WAITING'], () => ({
      status: 'REJECTED',
      reviewNote: reason,
    }));
    await this.tellCoach(row, 'not approved', `${row.item.name}: ${reason}`);
    return this.forAdmin(actor);
  }

  async saveItem(
    actor: Actor,
    id: string | null,
    input: SaveEquipmentInput,
  ): Promise<AdminEquipment> {
    const { clubId, userId } = actor;
    try {
      await this.prisma.unscoped.$transaction(async (tx) => {
        await lockClub(tx, clubId);
        if (id && !(await tx.equipmentItem.findFirst({ where: { id, clubId } }))) {
          throw new AppError('NOT_FOUND', 'This item does not exist.');
        }
        const item = id
          ? await tx.equipmentItem.update({ where: { id }, data: input })
          : await tx.equipmentItem.create({ data: { ...input, clubId } });
        await tx.auditLog.create({
          data: {
            clubId,
            actorId: userId,
            action: 'EQUIPMENT_SAVED',
            entity: 'equipment_item',
            entityId: item.id,
          },
        });
      });
    } catch (error) {
      if (isTaken(error)) {
        const message = 'An item with this name exists.';
        throw new AppError('CONFLICT', message, { name: message });
      }
      throw error;
    }
    return this.forAdmin(actor);
  }

  private async handOut(
    tx: Tx,
    { clubId }: Actor,
    request: { itemId: string; quantity: number; item: { total: number; inUse: number } },
  ): Promise<void> {
    const available = request.item.total - request.item.inUse;
    if (available < request.quantity) {
      throw new AppError('CONFLICT', `Only ${available} are in the store. Order more first.`);
    }
    await tx.equipmentItem.update({
      where: { id: request.itemId, clubId },
      data: { inUse: { increment: request.quantity } },
    });
  }

  /** One answer at a time. Two admins can't both answer the same request. */
  private answer(
    actor: Actor,
    id: string,
    from: EquipmentRequest['status'][],
    change: (
      tx: Tx,
      request: Prisma.EquipmentRequestGetPayload<{ include: { item: true } }>,
    ) => Promise<Partial<EquipmentRequest> | void> | Partial<EquipmentRequest>,
  ) {
    const { clubId, userId } = actor;
    return this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const include = { item: true, coach: { select: { userId: true } } } as const;
      const request = await tx.equipmentRequest.findFirst({ where: { id, clubId }, include });
      if (!request) throw new AppError('NOT_FOUND', 'This request does not exist.');
      if (!from.includes(request.status)) {
        throw new AppError('CONFLICT', 'This request was already answered.');
      }
      const { status = 'CONFIRMED', reviewNote = null } = (await change(tx, request)) ?? {};
      await tx.auditLog.create({
        data: {
          clubId,
          actorId: userId,
          action: `EQUIPMENT_${status}`,
          entity: 'equipment_request',
          entityId: id,
        },
      });
      return tx.equipmentRequest.update({
        where: { id, clubId },
        data: { status, reviewNote, reviewerId: userId, reviewedAt: this.clock.now() },
        include,
      });
    });
  }

  private tellCoach(
    { clubId, coach }: { clubId: string; coach: { userId: string } },
    what: string,
    body: string,
  ) {
    return this.notifier.send({
      clubId,
      userId: coach.userId,
      type: 'BOOKING',
      title: `Equipment ${what}`,
      body,
      deepLink: '/coach/equipment',
    });
  }
}
