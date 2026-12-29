import { randomUUID } from 'node:crypto';
import {
  ageOn,
  documentTypes,
  maxDocumentBytes,
  todayIn,
  type DocumentFileType,
  type DocumentUpload,
  type MembershipSwitch,
  type ReviewInput,
  type ReviewQuery,
  type SwitchReview,
  type SwitchReviewDetail,
  type UploadDocumentInput,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import { lockClub, nextReference } from '../db/numbering';
import { FileScanner, hasType } from '../documents/file-scanner';
import type { Document, Member, Prisma } from '../../generated/mysql/client';
import { isoDay, MemberContext } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';
import { Database } from '../db/database';
import { StorageService } from '../storage/storage.service';
import { canSwitch, switchRequestView, type SwitchRow } from './switch-rules';
import { createLogger } from '../logger';

const HOUR = 60 * 60_000;
/** Files that were attached and never sent are personal data that nobody needs. */
const DRAFT_LIFE = 30 * 24 * HOUR;
const draft = { switchRequestId: null, deletedAt: null } as const;

const withMember = { documents: true, member: true } as const;

const documentView = ({ id, type, fileName, sizeBytes }: Document) => ({
  id,
  type,
  fileName,
  sizeBytes,
});

/** An affiliate of 21 or older asks to become a main member. */
export class SwitchService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = createLogger(SwitchService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly storage: StorageService,
    private readonly scanner: FileScanner,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.removeOldDrafts().catch((error: unknown) =>
        this.logger.error('Removing old uploads failed', (error as Error).stack),
      );
    }, HOUR);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async state(actor: Actor): Promise<MembershipSwitch> {
    const { db, club, member } = await this.context.load(actor);
    const [documents, request] = await Promise.all([
      db.document.findMany({ where: { ...draft, ownerId: member.id, status: 'READY' } }),
      db.membershipSwitchRequest.findFirst({
        where: { memberId: member.id },
        include: { documents: true },
        orderBy: { id: 'desc' },
      }),
    ]);
    return {
      fullName: member.fullName,
      memberNo: member.membershipNo,
      type: member.type,
      canSwitch: canSwitch(member, todayIn(club.timezone, this.clock.now())),
      documents: documents.map(documentView),
      request: request && switchRequestView(request),
    };
  }

  async startUpload(actor: Actor, input: UploadDocumentInput): Promise<DocumentUpload> {
    const { db, member } = await this.eligible(actor);
    const key = `clubs/${actor.clubId}/documents/${member.id}/${randomUUID()}`;
    const { id } = await db.document.create({
      data: {
        clubId: actor.clubId,
        ownerId: member.id,
        type: input.type,
        fileKey: key,
        fileName: input.fileName,
        mimeType: input.contentType,
        sizeBytes: 0,
      },
    });
    return {
      id,
      target: await this.storage.uploadTarget(key, input.contentType, maxDocumentBytes),
    };
  }

  /** Checks the file itself. Only a file that passes counts as attached. */
  async finishUpload(actor: Actor, id: string): Promise<MembershipSwitch> {
    const { db, member } = await this.eligible(actor);
    const document = await db.document.findFirst({ where: { ...draft, id, ownerId: member.id } });
    if (!document) throw new AppError('NOT_FOUND', 'This upload does not exist.');
    if (document.status === 'READY') return this.state(actor);
    const stored = await this.storage.find(document.fileKey);
    if (!stored) throw new AppError('FILE_INVALID', 'The file did not arrive.');
    // The size comes first, so that a huge file is never read.
    const file = stored.size <= maxDocumentBytes ? await this.storage.read(document.fileKey) : null;
    const good =
      file &&
      hasType(file, document.mimeType as DocumentFileType) &&
      (await this.scanner.isClean(file));
    if (!good) {
      await this.discard([document]);
      throw new AppError('FILE_INVALID', 'This file could not be used.');
    }
    const older = await db.document.findMany({
      where: { ...draft, ownerId: member.id, type: document.type, id: { not: id } },
    });
    await db.document.update({ where: { id }, data: { status: 'READY', sizeBytes: stored.size } });
    await this.discard(older);
    return this.state(actor);
  }

  async submit(actor: Actor): Promise<MembershipSwitch> {
    const { db, club, member } = await this.eligible(actor);
    const { clubId, userId } = actor;
    const now = this.clock.now();
    const reference = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const ofMember = { clubId, memberId: member.id, status: 'PENDING' as const };
      if (await tx.membershipSwitchRequest.findFirst({ where: ofMember })) return null;
      const documents = await tx.document.findMany({
        where: { ...draft, clubId, ownerId: member.id, status: 'READY' },
        orderBy: { id: 'desc' },
      });
      const chosen = documentTypes.map((type) => documents.find((one) => one.type === type));
      const missing = documentTypes.filter((_type, index) => !chosen[index]);
      if (missing.length) {
        throw new AppError(
          'VALIDATION_FAILED',
          'Attach every document first.',
          Object.fromEntries(missing.map((type) => [type, 'missing'])),
        );
      }
      const prefix = `MSW-${todayIn(club.timezone, now).slice(2, 7).replace('-', '')}-`;
      const last = await tx.membershipSwitchRequest.findFirst({
        where: { clubId, reference: { startsWith: prefix } },
        orderBy: { reference: 'desc' },
      });
      const request = await tx.membershipSwitchRequest.create({
        data: {
          clubId,
          memberId: member.id,
          reference: nextReference(prefix, last?.reference),
          createdAt: now,
        },
      });
      await tx.document.updateMany({
        where: { id: { in: chosen.flatMap((one) => (one ? [one.id] : [])) } },
        data: { switchRequestId: request.id },
      });
      return request.reference;
    });
    if (reference) {
      const notice = { clubId, type: 'MEMBERSHIP' as const };
      await this.notifier.send({
        ...notice,
        userId,
        title: 'Request submitted',
        body: `The club is checking your documents, ${reference}`,
        deepLink: '/membership/switch',
      });
      await this.notifier.sendToAdmins({
        ...notice,
        title: 'New request to become a main member',
        body: `${member.fullName}, ${reference}`,
        deepLink: '/admin/memberships?tab=switches',
      });
    }
    return this.state(actor);
  }

  async reviews(actor: Actor, { status, cursor, limit }: ReviewQuery) {
    const today = await this.today(actor.clubId);
    const rows = await this.prisma.forClub(actor.clubId).membershipSwitchRequest.findMany({
      where: { status },
      include: withMember,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    return {
      items: rows.slice(0, limit).map((row) => reviewView(row, today)),
      next: rows.length > limit ? (rows[limit - 1]?.id ?? null) : null,
    };
  }

  async reviewDetail(actor: Actor, id: string): Promise<SwitchReviewDetail> {
    const request = await this.findRequest(actor, id);
    // Opening identity papers is recorded.
    await this.audit(this.prisma.unscoped, actor, 'SWITCH_DOCUMENTS_OPENED', id);
    const ready = request.documents.filter(({ status }) => status === 'READY');
    return {
      ...reviewView(request, await this.today(actor.clubId)),
      files: await Promise.all(
        ready.map(async (document) => ({
          ...documentView(document),
          mimeType: document.mimeType,
          url: await this.storage.url(document.fileKey),
        })),
      ),
    };
  }

  async review(actor: Actor, id: string, { approve, note }: ReviewInput): Promise<SwitchReview> {
    const request = await this.findRequest(actor, id);
    await this.prisma.unscoped.$transaction(async (tx) => {
      const { count } = await tx.membershipSwitchRequest.updateMany({
        where: { id, clubId: actor.clubId, status: 'PENDING' },
        data: {
          status: approve ? 'APPROVED' : 'REJECTED',
          reviewerId: actor.userId,
          reviewedAt: this.clock.now(),
          reviewNote: note ?? null,
        },
      });
      if (count === 0) throw new AppError('CONFLICT', 'This request was already answered.');
      if (approve) {
        await tx.member.update({ where: { id: request.memberId }, data: { type: 'MAIN' } });
      }
      await this.audit(tx, actor, approve ? 'SWITCH_APPROVED' : 'SWITCH_REJECTED', id);
    });
    if (request.member.userId) {
      await this.notifier.send({
        clubId: actor.clubId,
        userId: request.member.userId,
        type: 'MEMBERSHIP',
        title: approve ? 'You are now a main member' : 'Your request was not accepted',
        body: approve ? 'Your member ID stays the same' : (note ?? ''),
        deepLink: approve ? '/membership' : '/membership/switch',
      });
    }
    return reviewView(await this.findRequest(actor, id), await this.today(actor.clubId));
  }

  /** Used when an account closes for good. */
  async removeDocuments(ownerId: string): Promise<void> {
    await this.discard(await this.prisma.unscoped.document.findMany({ where: { ownerId } }));
  }

  async removeOldDrafts(now = new Date()): Promise<void> {
    await this.discard(
      await this.prisma.unscoped.document.findMany({
        where: { ...draft, createdAt: { lt: new Date(now.getTime() - DRAFT_LIFE) } },
        take: 100,
      }),
    );
  }

  /** The file goes first: a row without a file is harmless, a file without a row is lost. */
  private async discard(documents: Document[]) {
    for (const { id, fileKey } of documents) {
      await this.storage.remove(fileKey);
      await this.prisma.unscoped.document.delete({ where: { id } });
    }
  }

  private async eligible(actor: Actor) {
    const found = await this.context.load(actor);
    if (found.member.type === 'MAIN') {
      throw new AppError('CONFLICT', 'You are already a main member.');
    }
    if (!canSwitch(found.member, todayIn(found.club.timezone, this.clock.now()))) {
      throw new AppError('NOT_ELIGIBLE_AGE', 'You can ask for this from the age of 21.');
    }
    return found;
  }

  private async findRequest(actor: Actor, id: string) {
    const request = await this.prisma
      .forClub(actor.clubId)
      .membershipSwitchRequest.findFirst({ where: { id }, include: withMember });
    if (!request) throw new AppError('NOT_FOUND', 'This request does not exist.');
    return request;
  }

  private audit(tx: Prisma.TransactionClient, actor: Actor, action: string, entityId: string) {
    const { clubId, userId } = actor;
    return tx.auditLog.create({
      data: { clubId, actorId: userId, action, entity: 'membership_switch_request', entityId },
    });
  }

  private async today(clubId: string) {
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: clubId } });
    return todayIn(club.timezone, this.clock.now());
  }
}

function reviewView(row: SwitchRow & { member: Member }, today: string): SwitchReview {
  const birthDate = isoDay(row.member.birthDate);
  return {
    ...switchRequestView(row),
    id: row.id,
    member: {
      fullName: row.member.fullName,
      memberNo: row.member.membershipNo,
      birthDate,
      age: ageOn(today, birthDate),
    },
  };
}
