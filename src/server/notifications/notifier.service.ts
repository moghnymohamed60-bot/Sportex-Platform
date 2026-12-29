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

/** People can turn these off in Settings. The rest always arrives. */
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
      if (!user || (setting && !user[setting])) return;
      await db.notification.create({ data: { ...notice, createdAt: this.clock.now() } });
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
      where: {
        role: 'MEMBER',
        status: 'ACTIVE',
        deletedAt: null,
        ...(setting && { [setting]: true }),
      },
      select: { id: true },
    });
    const createdAt = this.clock.now();
    await db.notification.createMany({
      data: users.map(({ id: userId }) => ({ ...notice, userId, createdAt })),
    });
    return users.length;
  }
}
