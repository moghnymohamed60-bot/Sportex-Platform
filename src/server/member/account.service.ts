import { randomBytes, randomUUID } from 'node:crypto';
import {
  ageOn,
  maxPhotoBytes,
  photoTypes,
  todayIn,
  type ClubContact,
  type PhotoType,
  type Profile,
  type Settings,
  type UpdateSettingsInput,
} from '@/shared';
import { z } from 'zod';
import type { Actor } from '../auth/actor';
import { AuthService } from '../auth/auth.service';
import { BookingsService } from '../bookings/bookings.service';
import { AppError } from '../errors';
import { Clock } from '../clock';
import { SwitchService } from '../membership/switch.service';
import { Database } from '../db/database';
import { StorageService } from '../storage/storage.service';
import { TripsService } from '../trips/trips.service';
import { VisitorsService } from '../visitors/visitors.service';
import { MemberContext } from './member-context';
import { NewsService } from './news.service';
import { createLogger } from '../logger';

const HOUR = 60 * 60 * 1000;
/** Time in which the club can still undo a deletion. */
const GRACE = 30 * 24 * HOUR;

const settingsFields = {
  notifyTraining: true,
  notifyNews: true,
  notifyPayments: true,
  twoStep: true,
} as const;
const contactSchema = z.object({ email: z.string().nullish(), phone: z.string().nullish() });

export class AccountService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = createLogger(AccountService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly news: NewsService,
    private readonly storage: StorageService,
    private readonly bookings: BookingsService,
    private readonly trips: TripsService,
    private readonly visitors: VisitorsService,
    private readonly switches: SwitchService,
    private readonly auth: AuthService,
    private readonly clock: Clock,
  ) {}

  onApplicationBootstrap() {
    const run = () =>
      this.anonymiseDue().catch((error: unknown) =>
        this.logger.error('Removing deleted accounts failed', (error as Error).stack),
      );
    this.timer = setInterval(run, HOUR);
    this.timer.unref();
    void run();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async profile(actor: Actor): Promise<Profile> {
    const now = this.clock.now();
    const { db, club, member, teams } = await this.context.load(actor);
    const [family, unread, photoUrl] = await Promise.all([
      db.familyLink.findMany({
        where: { ownerId: member.id, member: { deletedAt: null } },
        include: { member: true },
        orderBy: { id: 'asc' },
      }),
      this.news.unread(actor),
      member.photoKey ? this.storage.url(member.photoKey) : null,
    ]);
    const birthDate = member.birthDate.toISOString().slice(0, 10);
    return {
      now: now.toISOString(),
      fullName: member.fullName,
      memberNo: member.membershipNo,
      type: member.type,
      birthDate,
      age: ageOn(todayIn(club.timezone, now), birthDate),
      photoUrl,
      teams,
      family: family.map((link) => ({
        id: link.member.id,
        fullName: link.member.fullName,
        memberNo: link.member.membershipNo,
        type: link.member.type,
        relation: link.relation,
      })),
      unread,
    };
  }

  async club(actor: Actor): Promise<ClubContact> {
    const [club, setting] = await Promise.all([
      this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: actor.clubId } }),
      this.prisma.forClub(actor.clubId).setting.findFirst({ where: { key: 'contact' } }),
    ]);
    const contact = contactSchema.safeParse(setting?.value).data;
    return { name: club.name, email: contact?.email ?? null, phone: contact?.phone ?? null };
  }

  settings(actor: Actor): Promise<Settings> {
    return this.prisma
      .forClub(actor.clubId)
      .user.findUniqueOrThrow({ where: { id: actor.userId }, select: settingsFields });
  }

  updateSettings(actor: Actor, data: UpdateSettingsInput): Promise<Settings> {
    return this.prisma
      .forClub(actor.clubId)
      .user.update({ where: { id: actor.userId }, data, select: settingsFields });
  }

  async photoUpload(actor: Actor, contentType: PhotoType) {
    const { member } = await this.context.load(actor);
    const key = `${photoFolder(actor.clubId, member.id)}${randomUUID()}`;
    return this.storage.uploadTarget(key, contentType, maxPhotoBytes);
  }

  async setPhoto(actor: Actor, key: string) {
    const { db, member } = await this.context.load(actor);
    // Another member's file must not become this member's photo.
    const mine = key.startsWith(photoFolder(actor.clubId, member.id));
    const file = mine ? await this.storage.find(key) : null;
    const allowed =
      file && file.size <= maxPhotoBytes && photoTypes.includes(file.contentType as PhotoType);
    if (!allowed) throw new AppError('FILE_INVALID', 'This photo could not be used.');
    await db.member.update({ where: { id: member.id }, data: { photoKey: key } });
    if (member.photoKey && member.photoKey !== key) await this.storage.remove(member.photoKey);
  }

  async removePhoto(actor: Actor) {
    const { db, member } = await this.context.load(actor);
    if (!member.photoKey) return;
    await db.member.update({ where: { id: member.id }, data: { photoKey: null } });
    await this.storage.remove(member.photoKey);
  }

  /** Closes the account at once. The personal data goes after the grace period. */
  async requestDeletion(actor: Actor, password: string) {
    await this.auth.confirmPassword(actor.userId, password);
    // Frees courts and seats that nobody will use, and returns money that is still refundable.
    await this.bookings.cancelUpcoming(actor);
    await this.trips.cancelUpcoming(actor);
    await this.visitors.cancelUpcoming(actor);
    const now = new Date();
    await this.prisma.unscoped.$transaction(async (tx) => {
      const { userId, clubId } = actor;
      await tx.user.update({
        where: { id: userId },
        data: { deletedAt: now, deletionDueAt: new Date(now.getTime() + GRACE) },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.pushToken.deleteMany({ where: { userId } });
      const waiting = { member: { userId }, status: 'PENDING' as const };
      await tx.teamRegistration.updateMany({ where: waiting, data: { status: 'CANCELLED' } });
      await tx.membershipSwitchRequest.updateMany({
        where: waiting,
        data: { status: 'CANCELLED' },
      });
      await tx.auditLog.create({
        data: {
          clubId,
          actorId: userId,
          action: 'ACCOUNT_DELETED',
          entity: 'user',
          entityId: userId,
        },
      });
    });
  }

  /**
   * Removes the personal data of accounts whose grace period is over. Payments, attendance
   * and match results stay for the club's books, on a record that names nobody.
   */
  async anonymiseDue(now = new Date()): Promise<number> {
    const due = await this.prisma.unscoped.user.findMany({
      where: { deletedAt: { not: null }, deletionDueAt: { lte: now } },
      include: { member: true },
    });
    for (const { id, member } of due) {
      if (member?.photoKey) await this.storage.remove(member.photoKey);
      if (member) await this.switches.removeDocuments(member.id);
      await this.prisma.unscoped.$transaction(async (tx) => {
        if (member) {
          const ofMember = { memberId: member.id };
          await tx.familyLink.deleteMany({
            where: { OR: [ofMember, { ownerId: member.id }] },
          });
          await tx.teamPlayer.updateMany({
            where: { ...ofMember, leftOn: null },
            data: { leftOn: now, shirtNo: null },
          });
          await tx.coachComment.deleteMany({ where: { player: ofMember } });
          await tx.injuryReport.updateMany({
            where: { player: ofMember },
            data: { description: '' },
          });
          await tx.recoveryQuestion.updateMany({
            where: { medicalCase: ofMember },
            data: { question: '', answer: null },
          });
          await tx.bookingPlayer.deleteMany({ where: ofMember });
          await tx.otpCode.deleteMany({ where: ofMember });
          await tx.visitorInvite.updateMany({
            where: ofMember,
            data: {
              visitorName: 'Deleted visitor',
              visitorNameAr: null,
              visitorPhone: null,
              visitorBirthDate: new Date('1900-01-01'),
              reviewNote: null,
            },
          });
          await tx.teamRegistration.updateMany({ where: ofMember, data: { reviewNote: null } });
          await tx.membershipSwitchRequest.updateMany({
            where: ofMember,
            data: { reviewNote: null },
          });
          await tx.member.update({
            where: { id: member.id },
            data: {
              userId: null,
              fullName: 'Deleted member',
              fullNameAr: null,
              nationalId: null,
              email: null,
              phone: null,
              photoKey: null,
              // The year alone keeps age-group records right.
              birthDate: new Date(Date.UTC(member.birthDate.getUTCFullYear(), 0, 1)),
              deletedAt: now,
            },
          });
        }
        await tx.notification.deleteMany({ where: { userId: id } });
        await tx.otpCode.deleteMany({ where: { userId: id } });
        await tx.passwordReset.deleteMany({ where: { userId: id } });
        await tx.refreshToken.deleteMany({ where: { userId: id } });
        await tx.user.update({
          where: { id },
          data: {
            email: `deleted-${id}@deleted.invalid`,
            passwordHash: randomBytes(32).toString('hex'),
            deletionDueAt: null,
          },
        });
      });
    }
    return due.length;
  }
}

const photoFolder = (clubId: string, memberId: string) => `clubs/${clubId}/photos/${memberId}/`;
