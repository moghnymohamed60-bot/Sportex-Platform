import type { PushTokenInput } from '@/shared';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import type { NotificationType } from '../generated/db/client';
import { Database } from '../db/database';
import { type PushMessage, PushService } from './push.service';
import { createLogger } from '../logger';

export interface Notice {
  clubId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  deepLink?: string;
}

/** The setting that turns the phone alert off. The list in the app always gets the notice. */
const settingFor = {
  TRAINING: 'notifyTraining',
  MATCH: 'notifyTraining',
  ANNOUNCEMENT: 'notifyNews',
  PAYMENT: 'notifyPayments',
} as const satisfies Partial<Record<NotificationType, string>>;

/** Adds a notice to the person's list and sends it to their phones. */
export class NotifierService {
  private readonly logger = createLogger(NotifierService.name);

  constructor(
    private readonly prisma: Database,
    private readonly push: PushService,
    private readonly clock: Clock,
  ) {}

  /** Never fails: what the notice is about has already happened. */
  async send(notice: Notice): Promise<void> {
    try {
      const { userId, type, title, body, deepLink } = notice;
      const db = this.prisma.forClub(notice.clubId);
      await db.notification.create({
        data: { ...notice, createdAt: this.clock.now() },
      });
      const user = await db.user.findFirst({
        where: { id: userId, deletedAt: null },
        include: { pushTokens: true },
      });
      const setting = settingFor[type as keyof typeof settingFor];
      if (!user || (setting && !user[setting]) || user.pushTokens.length === 0) return;
      const dead = await this.push.send(
        user.pushTokens.map(({ token }) => ({ to: token, title, body, data: { deepLink } })),
      );
      if (dead.length) await db.pushToken.deleteMany({ where: { token: { in: dead } } });
    } catch (error) {
      this.logger.error('A notification was not sent', (error as Error).stack);
    }
  }

  /** Tells everybody who runs the club that something waits for them. */
  async sendToAdmins(notice: Omit<Notice, 'userId'>): Promise<void> {
    const admins = await this.prisma
      .forClub(notice.clubId)
      .user.findMany({ where: { role: 'ADMIN', deletedAt: null }, select: { id: true } });
    for (const { id } of admins) await this.send({ ...notice, userId: id });
  }

  /** Club news. Returns how many people got it; the phone alerts follow in the background. */
  async sendToMembers(notice: Omit<Notice, 'userId'>): Promise<number> {
    const db = this.prisma.forClub(notice.clubId);
    const users = await db.user.findMany({
      where: { role: 'MEMBER', status: 'ACTIVE', deletedAt: null },
      include: { pushTokens: true },
    });
    const createdAt = this.clock.now();
    await db.notification.createMany({
      data: users.map(({ id: userId }) => ({ ...notice, userId, createdAt })),
    });
    const { type, title, body, deepLink } = notice;
    const setting = settingFor[type as keyof typeof settingFor];
    const messages = users
      .filter((user) => !setting || user[setting])
      .flatMap(({ pushTokens }) =>
        pushTokens.map(({ token }) => ({ to: token, title, body, data: { deepLink } })),
      );
    void this.pushAll(notice.clubId, messages);
    return users.length;
  }

  private async pushAll(clubId: string, messages: PushMessage[]) {
    // The push service takes 100 messages at a time.
    for (let from = 0; from < messages.length; from += 100) {
      try {
        const dead = await this.push.send(messages.slice(from, from + 100));
        if (dead.length === 0) continue;
        await this.prisma.forClub(clubId).pushToken.deleteMany({ where: { token: { in: dead } } });
      } catch (error) {
        this.logger.error('Club news did not reach some phones', (error as Error).stack);
      }
    }
  }

  async addToken(actor: Actor, { token, platform }: PushTokenInput) {
    // A phone belongs to whoever logged in last, also when that was at another club.
    const owner = { clubId: actor.clubId, userId: actor.userId, platform };
    await this.prisma.unscoped.pushToken.upsert({
      where: { token },
      create: { token, ...owner },
      update: owner,
    });
  }

  async removeToken(actor: Actor, token: string) {
    await this.prisma
      .forClub(actor.clubId)
      .pushToken.deleteMany({ where: { token, userId: actor.userId } });
  }
}
