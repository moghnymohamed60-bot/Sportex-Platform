import type { Announcement, AnnouncementPage, NotificationPage, PageQuery } from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import type { Announcement as AnnouncementRow } from '../../generated/mysql/client';
import { Database } from '../db/database';
import { StorageService } from '../storage/storage.service';

/** Club announcements, and each person's own notifications. */
export class NewsService {
  constructor(
    private readonly prisma: Database,
    private readonly storage: StorageService,
    private readonly clock: Clock,
  ) {}

  /** Only what is already published. */
  published() {
    return { deletedAt: null, publishedAt: { lte: this.clock.now() } };
  }

  async view(row: AnnouncementRow): Promise<Announcement> {
    return {
      id: row.id,
      title: row.title,
      tag: row.tag,
      body: row.body,
      imageUrl: row.imageKey && (await this.storage.url(row.imageKey)),
      imageAlt: row.imageAlt,
      imageHash: row.imageHash,
      eventAt: row.eventAt?.toISOString() ?? null,
      eventPlace: row.eventPlace,
      publishedAt: (row.publishedAt as Date).toISOString(),
    };
  }

  async announcements(actor: Actor, { cursor, limit }: PageQuery): Promise<AnnouncementPage> {
    const rows = await this.prisma.forClub(actor.clubId).announcement.findMany({
      where: this.published(),
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    const items = await Promise.all(rows.slice(0, limit).map((row) => this.view(row)));
    return { now: this.clock.now().toISOString(), items, next: nextCursor(rows, limit) };
  }

  async announcement(actor: Actor, id: string): Promise<Announcement> {
    const row = await this.prisma
      .forClub(actor.clubId)
      .announcement.findFirst({ where: { ...this.published(), id } });
    if (!row) throw new AppError('NOT_FOUND', 'This announcement is no longer available.');
    return this.view(row);
  }

  async notifications(actor: Actor, { cursor, limit }: PageQuery): Promise<NotificationPage> {
    const db = this.prisma.forClub(actor.clubId);
    const mine = { userId: actor.userId };
    const [rows, unread] = await Promise.all([
      db.notification.findMany({
        where: mine,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      }),
      this.unread(actor),
    ]);
    return {
      now: this.clock.now().toISOString(),
      unread,
      items: rows.slice(0, limit).map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        deepLink: row.deepLink,
        read: row.readAt !== null,
        createdAt: row.createdAt.toISOString(),
      })),
      next: nextCursor(rows, limit),
    };
  }

  unread(actor: Actor) {
    return this.prisma
      .forClub(actor.clubId)
      .notification.count({ where: { userId: actor.userId, readAt: null } });
  }

  async markRead(actor: Actor, id?: string) {
    const db = this.prisma.forClub(actor.clubId);
    const mine = { userId: actor.userId, ...(id && { id }) };
    if (id && !(await db.notification.findFirst({ where: mine }))) {
      throw new AppError('NOT_FOUND', 'This notification does not exist.');
    }
    await db.notification.updateMany({
      where: { ...mine, readAt: null },
      data: { readAt: this.clock.now() },
    });
  }
}

function nextCursor(rows: { id: string }[], limit: number) {
  return rows.length > limit ? (rows[limit - 1]?.id ?? null) : null;
}
