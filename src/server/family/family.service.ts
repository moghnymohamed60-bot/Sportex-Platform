import {
  ageOn,
  todayIn,
  type AddFamilyInput,
  type Family,
  type FamilyMember,
  type FamilyRecord,
  type FindFamilyInput,
  type FoundFamily,
  type Relation,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import type { Member } from '../../generated/mysql/client';
import { isoDay, MemberContext, teamRef } from '../member/member-context';
import { nextSessions } from '../member/sessions';
import { NotifierService } from '../notifications/notifier.service';
import { isTaken } from '../db/is-taken';

const UP_NEXT = 3;

export class FamilyService {
  constructor(
    private readonly context: MemberContext,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  async list(actor: Actor): Promise<Family> {
    const { db, club, people } = await this.context.circle(actor);
    const today = todayIn(club.timezone, this.clock.now());
    const paid = await db.membership.findMany({
      where: {
        memberId: { in: people.map(({ member }) => member.id) },
        status: 'ACTIVE',
        startsOn: { lte: new Date(today) },
        endsOn: { gte: new Date(today) },
      },
      select: { memberId: true },
    });
    const active = new Set(paid.map(({ memberId }) => memberId));
    return {
      people: people.map(({ member, relation }): FamilyMember => ({
        id: member.id,
        fullName: member.fullName,
        memberNo: member.membershipNo,
        type: member.type,
        birthDate: isoDay(member.birthDate),
        relation,
        active: active.has(member.id),
      })),
    };
  }

  async find(actor: Actor, input: FindFamilyInput): Promise<FoundFamily> {
    const { self, found, today } = await this.match(actor, input);
    const birthDate = isoDay(found.birthDate);
    return {
      fullName: found.fullName,
      memberNo: found.membershipNo,
      birthDate,
      age: ageOn(today, birthDate),
      type: found.type,
      relations: possibleRelations(self, found, today),
    };
  }

  async add(actor: Actor, input: AddFamilyInput): Promise<Family> {
    const { db, self, found, today } = await this.match(actor, input);
    if (!possibleRelations(self, found, today).includes(input.relation)) {
      throw new AppError('VALIDATION_FAILED', 'This relation does not fit.', {
        relation: 'does not fit',
      });
    }
    try {
      await db.familyLink.create({
        data: {
          clubId: actor.clubId,
          ownerId: self.id,
          memberId: found.id,
          relation: input.relation,
        },
      });
    } catch (error) {
      if (isTaken(error)) throw alreadyLinked();
      throw error;
    }
    const notice = { clubId: actor.clubId, type: 'FAMILY' as const, deepLink: '/family' };
    await this.notifier.send({
      ...notice,
      userId: actor.userId,
      title: 'Family membership',
      body: `${found.fullName} is now in your family`,
    });
    if (found.userId) {
      await this.notifier.send({
        ...notice,
        userId: found.userId,
        title: 'Family membership',
        body: `${self.fullName} added you to their family`,
      });
    }
    return this.list(actor);
  }

  async remove(actor: Actor, memberId: string): Promise<void> {
    const { db, member } = await this.context.load(actor);
    const link = await db.familyLink.findFirst({
      where: { ownerId: member.id, memberId },
      include: { member: true },
    });
    if (!link) return;
    // The main member holds the membership that an affiliate depends on.
    if (member.type === 'AFFILIATE' && link.member.type === 'MAIN') {
      throw new AppError('FORBIDDEN', 'An affiliate cannot remove the main member.');
    }
    await db.familyLink.deleteMany({ where: { id: link.id } });
    await this.notifier.send({
      clubId: actor.clubId,
      userId: actor.userId,
      type: 'FAMILY',
      title: 'Family membership',
      body: `${link.member.fullName} is no longer in your family`,
      deepLink: '/family',
    });
  }

  async record(actor: Actor, memberId: string): Promise<FamilyRecord> {
    const person = (await this.list(actor)).people.find(({ id }) => id === memberId);
    if (!person) throw new AppError('NOT_FOUND', 'This person is not in your family.');
    const { db } = await this.context.load(actor);
    const [players, attendance] = await Promise.all([
      db.teamPlayer.findMany({
        where: { memberId, leftOn: null, team: { deletedAt: null } },
        include: { team: { include: { sport: true } } },
        orderBy: { id: 'asc' },
      }),
      db.attendance.groupBy({
        by: ['status'],
        // The same rule as on the player's own dashboard.
        where: { player: { memberId }, status: { not: 'EXCUSED_MEDICAL' } },
        _count: true,
      }),
    ]);
    return {
      ...person,
      attendance: {
        attended: attendance.find((row) => row.status === 'ATTENDED')?._count ?? 0,
        total: attendance.reduce((sum, row) => sum + row._count, 0),
      },
      teams: players.map(teamRef),
      upNext: await nextSessions(
        db,
        players.map((player) => player.teamId),
        this.clock.now(),
        UP_NEXT,
      ),
    };
  }

  /** Finds a member by number and birth date together. The answer never says which was wrong. */
  private async match(actor: Actor, { number, birthDate }: FindFamilyInput) {
    const { db, club, member: self, people } = await this.context.circle(actor);
    const found = await db.member.findFirst({
      where: {
        OR: [{ membershipNo: number }, { nationalId: number }],
        birthDate: new Date(birthDate),
        deletedAt: null,
      },
    });
    if (!found) {
      throw new AppError('MEMBERSHIP_NOT_MATCHED', 'No member has this ID and birth date.');
    }
    if (found.id === self.id) throw new AppError('CONFLICT', 'This is your own membership.');
    if (people.some(({ member }) => member.id === found.id)) throw alreadyLinked();
    return { db, self, found, today: todayIn(club.timezone, this.clock.now()) };
  }
}

const alreadyLinked = () => new AppError('CONFLICT', 'This person is already in your family.');

const PARENT_GAP = 15;
const ADULT = 18;

/** Only relations that the ages and the gender allow. */
function possibleRelations(self: Member, other: Member, today: string): Relation[] {
  const female = other.gender === 'FEMALE';
  const [age, otherAge] = [self, other].map((one) => ageOn(today, isoDay(one.birthDate))) as [
    number,
    number,
  ];
  const relations: Relation[] = [];
  if (otherAge - age >= PARENT_GAP) relations.push(female ? 'MOTHER' : 'FATHER');
  if (age - otherAge >= PARENT_GAP) relations.push(female ? 'DAUGHTER' : 'SON');
  relations.push(female ? 'SISTER' : 'BROTHER');
  if (Math.min(age, otherAge) >= ADULT) relations.push('SPOUSE');
  return relations;
}
