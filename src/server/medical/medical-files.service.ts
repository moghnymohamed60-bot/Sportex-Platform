import { randomUUID } from 'node:crypto';
import {
  maxDocumentBytes,
  type DocumentFileType,
  type DocumentUpload,
  type MedicalFileView,
  type UploadMedicalFileInput,
} from '@/shared';
import type { MedicalFile } from '../../generated/mysql/client';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { Database } from '../db/database';
import { FileScanner, hasType } from '../documents/file-scanner';
import { AppError } from '../errors';
import { StorageService } from '../storage/storage.service';

const DAY = 24 * 60 * 60_000;
const MOST = 20;

/** Scans and letters of a case. Only the medical team opens them, with links that run out. */
export class MedicalFilesService {
  constructor(
    private readonly prisma: Database,
    private readonly storage: StorageService,
    private readonly scanner: FileScanner,
    private readonly clock: Clock,
  ) {}

  async ofCase(clubId: string, medicalCaseId: string): Promise<MedicalFileView[]> {
    const rows = await this.prisma.forClub(clubId).medicalFile.findMany({
      where: { medicalCaseId, status: 'READY' },
      include: { doctor: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        fileName: row.fileName,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        at: row.createdAt.toISOString(),
        by: row.doctor.fullName,
        url: await this.storage.url(row.fileKey),
      })),
    );
  }

  async start(
    actor: Actor,
    caseId: string,
    input: UploadMedicalFileInput,
  ): Promise<DocumentUpload> {
    const { clubId } = actor;
    const { db, doctor } = await this.load(actor);
    const found = await db.medicalCase.findFirst({ where: { id: caseId } });
    if (!found) throw new AppError('NOT_FOUND', 'This case does not exist.');
    if (
      (await db.medicalFile.count({ where: { medicalCaseId: caseId, status: 'READY' } })) >= MOST
    ) {
      throw new AppError('CONFLICT', `A case holds up to ${MOST} files.`);
    }
    const fileKey = `clubs/${clubId}/medical/${caseId}/${randomUUID()}`;
    const { id } = await db.medicalFile.create({
      data: {
        clubId,
        medicalCaseId: caseId,
        doctorId: doctor.id,
        fileKey,
        fileName: input.fileName,
        mimeType: input.contentType,
        createdAt: this.clock.now(),
      },
    });
    return {
      id,
      target: await this.storage.uploadTarget(fileKey, input.contentType, maxDocumentBytes),
    };
  }

  /** Checks the file itself. Only a file that passes is added to the case. */
  async finish(actor: Actor, id: string): Promise<void> {
    const { db } = await this.load(actor);
    const row = await db.medicalFile.findFirst({ where: { id } });
    if (!row) throw new AppError('NOT_FOUND', 'This upload does not exist.');
    if (row.status === 'READY') return;
    const stored = await this.storage.find(row.fileKey);
    if (!stored) throw new AppError('FILE_INVALID', 'The file did not arrive.');
    const file = stored.size <= maxDocumentBytes ? await this.storage.read(row.fileKey) : null;
    const good =
      file && hasType(file, row.mimeType as DocumentFileType) && (await this.scanner.isClean(file));
    if (!good) {
      await this.discard([row]);
      throw new AppError('FILE_INVALID', 'This file could not be used.');
    }
    await db.medicalFile.update({
      where: { id },
      data: { status: 'READY', sizeBytes: stored.size },
    });
    await this.audit(actor, 'MEDICAL_FILE_ADDED', row.medicalCaseId);
  }

  async remove(actor: Actor, id: string): Promise<void> {
    const { db } = await this.load(actor);
    const row = await db.medicalFile.findFirst({ where: { id } });
    if (!row) throw new AppError('NOT_FOUND', 'This file does not exist.');
    await this.discard([row]);
    await this.audit(actor, 'MEDICAL_FILE_REMOVED', row.medicalCaseId);
  }

  /** Used when an account closes for good. */
  async removeOf(memberId: string): Promise<void> {
    await this.discard(
      await this.prisma.unscoped.medicalFile.findMany({ where: { medicalCase: { memberId } } }),
    );
  }

  /** Uploads that never finished. */
  async removeUnfinished(now = new Date()): Promise<void> {
    await this.discard(
      await this.prisma.unscoped.medicalFile.findMany({
        where: { status: { not: 'READY' }, createdAt: { lt: new Date(now.getTime() - DAY) } },
        take: 100,
      }),
    );
  }

  /** The file goes first: a row without a file is harmless, a file without a row is lost. */
  private async discard(rows: MedicalFile[]) {
    for (const { id, fileKey } of rows) {
      await this.storage.remove(fileKey);
      await this.prisma.unscoped.medicalFile.delete({ where: { id } });
    }
  }

  private async load(actor: Actor) {
    const db = this.prisma.forClub(actor.clubId);
    const doctor = await db.staff.findFirst({
      where: { userId: actor.userId, role: 'DOCTOR', deletedAt: null },
    });
    if (!doctor) throw new AppError('NOT_FOUND', 'This login has no doctor record.');
    return { db, doctor };
  }

  private audit({ clubId, userId }: Actor, action: string, entityId: string) {
    return this.prisma.unscoped.auditLog.create({
      data: { clubId, actorId: userId, action, entity: 'medical_case', entityId },
    });
  }
}
