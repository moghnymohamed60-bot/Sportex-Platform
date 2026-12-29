import { createHash, randomBytes } from 'node:crypto';
import {
  shortTeamName,
  type ChangePasswordInput,
  type LoginCodeInput,
  type LoginInput,
  type ResetPasswordInput,
  type Role,
  type SessionUser,
} from '@/shared';
import { hash, verify } from '@node-rs/argon2';
import type { Actor } from './actor';
import { AppError } from '../errors';
import type { Config } from '../config';
import { EmailService } from '../email/email.service';
import { Database } from '../db/database';
import { OtpService } from './otp.service';
import { type Device, type OpenedSession, SessionService } from './session.service';
import { createLogger } from '../logger';

const MINUTE = 60_000;
const RESET_TTL = 30 * MINUTE;
const LOCK_TIME = 15 * MINUTE;
const MAX_FAILED_LOGINS = 5;
const MAX_RESETS_PER_HOUR = 3;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
const fromNow = (ms: number) => new Date(Date.now() + ms);

/** With two-step verification on, the password only leads to a code sent by email. */
export type LoginOutcome =
  { session: OpenedSession; user: SessionUser } | { loginId: string; email: string };

export class AuthService {
  private readonly logger = createLogger(AuthService.name);
  /** Checked when the email is unknown, so both cases take the same time. */
  private readonly dummyHash = hash(newToken());
  private readonly db;

  constructor(
    prisma: Database,
    private readonly sessions: SessionService,
    private readonly email: EmailService,
    private readonly otp: OtpService,
    private readonly config: Config,
  ) {
    this.db = prisma.unscoped;
  }

  async login({ email, password }: LoginInput, device: Device): Promise<LoginOutcome> {
    const user = await this.db.user.findFirst({
      where: {
        email,
        status: { in: ['ACTIVE', 'LOCKED'] },
        deletedAt: null,
        club: { isActive: true },
      },
    });
    if (!user) {
      await verify(await this.dummyHash, password);
      throw this.wrongLogin();
    }
    if (user.status === 'LOCKED') throw this.locked();

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil <= now) {
      await this.db.user.updateMany({
        where: { id: user.id, lockedUntil: user.lockedUntil },
        data: { failedLogins: 0, lockedUntil: null },
      });
    }
    // The attempt is counted before the check, so parallel guesses cannot pass the limit.
    const { count } = await this.db.user.updateMany({
      where: { id: user.id, lockedUntil: null, failedLogins: { lt: MAX_FAILED_LOGINS } },
      data: { failedLogins: { increment: 1 } },
    });
    if (count === 0) throw this.locked();

    if (!(await verify(user.passwordHash, password))) {
      await this.db.user.updateMany({
        where: { id: user.id, lockedUntil: null, failedLogins: { gte: MAX_FAILED_LOGINS } },
        data: { lockedUntil: fromNow(LOCK_TIME) },
      });
      throw this.wrongLogin();
    }

    await this.db.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, lockedUntil: null },
    });
    if (!user.twoStep) return this.openSession(user, device);
    const loginId = await this.otp.send(
      { userId: user.id },
      {
        purpose: 'LOGIN',
        clubId: user.clubId,
        email: user.email,
        text: (code) => `Your Sportex login code is ${code}.`,
      },
    );
    return { loginId, email: user.email };
  }

  async loginCode({ loginId, code }: LoginCodeInput, device: Device) {
    const otp = await this.otp.check(loginId, 'LOGIN', code);
    const user = await this.db.user.findFirst({
      where: {
        id: otp.userId ?? '',
        status: 'ACTIVE',
        deletedAt: null,
        club: { isActive: true },
      },
    });
    if (!user) throw this.wrongLogin();
    await this.otp.consume(otp.id);
    return this.openSession(user, device);
  }

  /** Ends every login. The caller gets a new token and stays logged in. */
  async changePassword({ userId, role }: Actor, input: ChangePasswordInput, device: Device) {
    await this.confirmPassword(userId, input.currentPassword);
    const passwordHash = await hash(input.password);
    const now = new Date();
    await this.db.$transaction([
      this.db.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.db.webSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.db.passwordReset.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: now },
      }),
      this.db.otpCode.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: now },
      }),
    ]);
    return this.sessions.open({ id: userId, role }, device);
  }

  /** For a person who is logged in and about to do something that needs the password again. */
  async confirmPassword(userId: string, password: string) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verify(user.passwordHash, password))) {
      throw new AppError('PASSWORD_WRONG', 'That password is not right.', {
        password: 'That password is not right.',
      });
    }
  }

  async me(userId: string): Promise<SessionUser> {
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        club: true,
        member: true,
        staff: {
          include: {
            teams: {
              include: { sport: true },
              where: { deletedAt: null },
              orderBy: { createdAt: 'asc' },
              take: 1,
            },
          },
        },
      },
    });
    const team = user.staff?.teams[0];
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.member?.fullName ?? user.staff?.fullName ?? user.email,
      club: { id: user.club.id, name: user.club.name, timezone: user.club.timezone },
      memberType: user.member?.type ?? null,
      staffNo: user.staff?.staffNo ?? null,
      teamName: team ? `${team.sport.name} ${shortTeamName(team.name)}` : null,
    };
  }

  /** Answers the same way whether or not the account exists. The work runs after the reply. */
  forgotPassword(email: string) {
    this.sendReset(email).catch((error: unknown) =>
      this.logger.error('Password reset email failed', error instanceof Error ? error.stack : ''),
    );
  }

  private async sendReset(email: string) {
    const user = await this.db.user.findFirst({
      where: { email, status: 'ACTIVE', deletedAt: null, club: { isActive: true } },
    });
    if (!user) return;
    const recent = await this.db.passwordReset.count({
      where: { userId: user.id, createdAt: { gt: fromNow(-60 * MINUTE) } },
    });
    if (recent >= MAX_RESETS_PER_HOUR) return;

    const token = newToken();
    await this.db.passwordReset.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: fromNow(RESET_TTL) },
    });
    await this.email.send({
      to: user.email,
      subject: 'Reset your Sportex password',
      text: [
        'We received a request to reset your Sportex password.',
        `Open this link to choose a new one: ${this.config.APP_URL}/reset-password?token=${token}`,
        'The link works once and expires in 30 minutes. If you did not ask for this, ignore this email.',
      ].join('\n\n'),
    });
  }

  async resetPassword({ token, password }: ResetPasswordInput) {
    const now = new Date();
    const tokenHash = sha256(token);
    const passwordHash = await hash(password);
    await this.db.$transaction(async (tx) => {
      const { count } = await tx.passwordReset.updateMany({
        where: {
          tokenHash,
          usedAt: null,
          expiresAt: { gt: now },
          user: { status: 'ACTIVE', deletedAt: null, club: { isActive: true } },
        },
        data: { usedAt: now },
      });
      if (count === 0) {
        throw new AppError('NOT_FOUND', 'This link has expired or was already used.');
      }
      const { userId } = await tx.passwordReset.findUniqueOrThrow({ where: { tokenHash } });
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, failedLogins: 0, lockedUntil: null },
      });
      await tx.otpCode.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: now },
      });
      // Ends every other link and every open session.
      await tx.passwordReset.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: now },
      });
      await tx.webSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  }

  private async openSession(user: { id: string; role: Role }, device: Device) {
    await this.db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return { session: await this.sessions.open(user, device), user: await this.me(user.id) };
  }

  private wrongLogin() {
    return new AppError('AUTH_INVALID', 'Incorrect email or password. Please try again.');
  }

  private locked() {
    return new AppError(
      'ACCOUNT_LOCKED',
      'Too many failed attempts. Try again in 15 minutes or reset your password.',
    );
  }
}
