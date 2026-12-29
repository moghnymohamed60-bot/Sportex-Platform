import {
  ageOn,
  todayIn,
  type CompleteSignupInput,
  type MembershipInput,
  type SignupMember,
  type StartSignupInput,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { AppError } from '../errors';
import { Database } from '../db/database';
import { OtpService } from './otp.service';

const ADULT = 18;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** Runs before login, so there is no signed-in club. Every query names the club itself. */
export class SignupService {
  private readonly db;

  constructor(
    prisma: Database,
    private readonly otp: OtpService,
  ) {
    this.db = prisma.unscoped;
  }

  clubs() {
    return this.db.club.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async verify(input: MembershipInput): Promise<SignupMember> {
    const { member, age } = await this.findMember(input);
    return {
      fullName: member.fullName,
      membershipNo: member.membershipNo,
      birthDate: isoDay(member.birthDate),
      age,
      type: member.type,
    };
  }

  /**
   * Emails a code. The address must be the one in the club record. Otherwise anyone who knows
   * a member's number and birth date could open the account with their own email.
   */
  async start({ email, ...membership }: StartSignupInput) {
    const { member } = await this.findMember(membership);
    if (member.email?.trim().toLowerCase() !== email) {
      throw new AppError(
        'EMAIL_NOT_ON_RECORD',
        'This is not the email your club has on file. Ask the club to update it.',
        { email: 'This is not the email your club has on file.' },
      );
    }
    if (member.userId || (await this.db.user.findUnique({ where: { email } }))) {
      throw this.emailTaken();
    }
    const signupId = await this.otp.send(
      { memberId: member.id },
      {
        purpose: 'SIGNUP',
        clubId: member.clubId,
        email,
        text: (code) => `Your Sportex sign-up code is ${code}.`,
      },
    );
    return { signupId };
  }

  async complete({ signupId, code, password }: CompleteSignupInput) {
    const otp = await this.otp.check(signupId, 'SIGNUP', code);
    const { email, clubId } = otp;
    const memberId = otp.memberId as string;
    const passwordHash = await hash(password);
    try {
      await this.db.$transaction(async (tx) => {
        await this.otp.consume(otp.id, tx);
        const user = await tx.user.create({
          data: { clubId, email, passwordHash, role: 'MEMBER', status: 'ACTIVE' },
        });
        // The record may have changed since the code was sent.
        const linked = await tx.member.updateMany({
          where: { id: memberId, clubId, userId: null, email, deletedAt: null },
          data: { userId: user.id },
        });
        if (linked.count === 0) throw this.emailTaken();
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw this.emailTaken();
      throw error;
    }
  }

  private async findMember({ clubId, membershipNo, birthDate }: MembershipInput) {
    const member = await this.db.member.findFirst({
      where: {
        clubId,
        membershipNo,
        birthDate: new Date(birthDate),
        deletedAt: null,
        club: { isActive: true },
      },
      include: { club: true },
    });
    if (!member) {
      throw new AppError(
        'MEMBERSHIP_NOT_MATCHED',
        'Member ID and birth date do not match our records',
      );
    }
    const age = ageOn(todayIn(member.club.timezone), birthDate);
    if (age < ADULT && !member.guardianConsentAt) {
      throw new AppError(
        'GUARDIAN_CONSENT_REQUIRED',
        'A parent or guardian needs to give consent at the club first.',
      );
    }
    return { member, age };
  }

  private emailTaken() {
    const message = 'Email is already registered. Log in or use another email.';
    return new AppError('EMAIL_TAKEN', message, { email: message });
  }
}
