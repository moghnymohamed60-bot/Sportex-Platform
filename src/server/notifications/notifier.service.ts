import { Clock } from '../clock';
import type { NotificationType } from '../../generated/mysql/client';
import { Database } from '../db/database';
import { createLogger } from '../logger';

export interface Notice {
  clubId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  deepLink?: string;
}

/** When one of these is off, its notices still come into the list, but without the unread badge. */
const settingFor = {
  TRAINING: 'notifyTraining',
  MATCH: 'notifyTraining',
  ANNOUNCEMENT: 'notifyNews',
  PAYMENT: 'notifyPayments',
} as const satisfies Partial<Record<NotificationType, string>>;

/** Adds notices to people's lists. */
export class NotifierService {
  private readonly logger = createLogger(NotifierService.name);

  constructor(
    private readonly prisma: Database,
    private readonly clock: Clock,
  ) {}

  /** Never fails: what the notice is about has already happened. */
  async send(notice: Notice): Promise<void> {
    try {
      const db = this.prisma.forClub(notice.clubId);
      const user = await db.user.findFirst({ where: { id: notice.userId, deletedAt: null } });
      const setting = settingFor[notice.type as keyof typeof settingFor];
      if (!user) return;
      const createdAt = this.clock.now();
      const readAt = setting && !user[setting] ? createdAt : null;
      await db.notification.create({ data: { ...notice, createdAt, readAt } });
    } catch (error) {
      this.logger.error('A notification was not saved', (error as Error).stack);
    }
  }

  /** Tells everybody who runs the club that something waits for them. */
  async sendToAdmins(notice: Omit<Notice, 'userId'>): Promise<void> {
    const admins = await this.prisma
      .forClub(notice.clubId)
      .user.findMany({ where: { role: 'ADMIN', deletedAt: null }, select: { id: true } });
    for (const { id } of admins) await this.send({ ...notice, userId: id });
  }

  /** Club news. Returns how many people got it. */
  async sendToMembers(notice: Omit<Notice, 'userId'>): Promise<number> {
    const db = this.prisma.forClub(notice.clubId);
    const setting = settingFor[notice.type as keyof typeof settingFor];
    const users = await db.user.findMany({
      where: { role: 'MEMBER', status: 'ACTIVE', deletedAt: null },
    });
    const createdAt = this.clock.now();
    await db.notification.createMany({
      data: users.map((user) => ({
        ...notice,
        userId: user.id,
        createdAt,
        readAt: setting && !user[setting] ? createdAt : null,
      })),
    });
    return users.length;
  }
}
