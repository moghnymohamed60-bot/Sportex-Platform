import { createHmac, randomInt } from 'node:crypto';
import { AppError } from '../errors';
import type { Config } from '../config';
import { EmailService } from '../email/email.service';
import type { OtpPurpose } from '../../generated/mysql/enums';
import { Database } from '../db/database';

const MINUTE = 60_000;
const CODE_TTL = 10 * MINUTE;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

interface NewCode {
  purpose: OtpPurpose;
  clubId: string;
  email: string;
  /** Sentence in the email that holds the code. */
  text: (code: string) => string;
}

/** Six-digit codes sent by email. Each is tied to one member or one login. */
export class OtpService {
  private readonly db;

  constructor(
    prisma: Database,
    private readonly email: EmailService,
    private readonly config: Config,
  ) {
    this.db = prisma.unscoped;
  }

  /** Sends a new code and returns its id. Only the newest code of an owner works. */
  async send(owner: { memberId: string } | { userId: string }, code: NewCode): Promise<string> {
    const { purpose, clubId, email, text } = code;
    const now = Date.now();
    const recent = await this.db.otpCode.count({
      where: { ...owner, purpose, createdAt: { gt: new Date(now - 60 * MINUTE) } },
    });
    if (recent >= MAX_CODES_PER_HOUR) {
      throw new AppError('RATE_LIMITED', 'Too many codes requested. Try again in an hour.');
    }
    const digits = String(randomInt(1_000_000)).padStart(6, '0');
    await this.db.otpCode.updateMany({
      where: { ...owner, purpose, consumedAt: null },
      data: { consumedAt: new Date(now) },
    });
    const otp = await this.db.otpCode.create({
      data: {
        ...owner,
        clubId,
        purpose,
        email,
        codeHash: this.hash(purpose, digits),
        expiresAt: new Date(now + CODE_TTL),
      },
    });
    await this.email.send({
      to: email,
      subject: `${digits} is your Sportex code`,
      text: [
        `${text(digits)} It expires in 10 minutes.`,
        'Do not share it with anyone. If you did not ask for this, ignore this email.',
      ].join('\n\n'),
    });
    return otp.id;
  }

  /** Checks a code without using it up. Call `consume` in the transaction that acts on it. */
  async check(id: string, purpose: OtpPurpose, code: string) {
    const open = { id, purpose, consumedAt: null, expiresAt: { gt: new Date() } };
    // The attempt is counted before the check, so parallel guesses cannot pass the limit.
    const { count } = await this.db.otpCode.updateMany({
      where: { ...open, attempts: { lt: MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (count === 0) throw this.expired();
    const otp = await this.db.otpCode.findFirst({
      where: { ...open, codeHash: this.hash(purpose, code) },
    });
    if (!otp) {
      throw new AppError('CODE_INVALID', 'That code is not right. Check it and try again.');
    }
    return otp;
  }

  /** Works once, also when two requests arrive together. */
  async consume(id: string, tx: Pick<typeof this.db, 'otpCode'> = this.db) {
    const now = new Date();
    const { count } = await tx.otpCode.updateMany({
      where: { id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (count === 0) throw this.expired();
  }

  /** Keyed, because a plain hash of six digits is quick to reverse. */
  private hash(purpose: OtpPurpose, code: string) {
    return createHmac('sha256', this.config.APP_SECRET)
      .update(`${purpose.toLowerCase()}:${code}`)
      .digest('hex');
  }

  private expired() {
    return new AppError('CODE_EXPIRED', 'This code no longer works. Request a new one.');
  }
}
