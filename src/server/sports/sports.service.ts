import {
  ageOn,
  outsideAgeGroup,
  todayIn,
  type CreateRegistrationInput,
  type JoinOptions,
  type JoinState,
  type Registration,
  type RegistrationReview,
  type ReviewInput,
  type ReviewQuery,
  type SportList,
  type SportTeams,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import type { FamilyRelation, Member, Prisma, Sport, Team } from '../../generated/mysql/client';
import { isoDay, MemberContext } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';
import { Database } from '../db/database';
import { StorageService } from '../storage/storage.service';

const ADULT = 18;
const playing = { leftOn: null };

const details = {
  team: { include: { sport: true, _count: { select: { teamPlayers: { where: playing } } } } },
  member: true,
} as const satisfies Prisma.TeamRegistrationInclude;
type Details = Prisma.TeamRegistrationGetPayload<{ include: typeof details }>;

const sportView = ({ id, name, slug, category }: Sport) => ({ id, name, slug, category });
const teamView = ({ id, name, kind, bornFrom, bornTo }: Team) => ({
  id,
  name,
  kind,
  bornFrom,
  bornTo,
});
/** "Football Under 12" */
const label = ({ team }: Details) => `${team.sport.name} ${team.name}`;

export class SportsService {
  constructor(
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly notifier: NotifierService,
    private readonly storage: StorageService,
    private readonly clock: Clock,
  ) {}

  async list(actor: Actor): Promise<SportList> {
    const { db, players, member } = await this.context.load(actor);
    const [sports, waiting] = await Promise.all([
      db.sport.findMany({
        where: { isActive: true },
        include: { teams: { where: { deletedAt: null }, orderBy: { id: 'asc' } } },
        orderBy: { id: 'asc' },
      }),
      db.teamRegistration.findMany({
        where: {
          status: 'PENDING',
          OR: [{ requestedById: actor.userId }, { memberId: member.id }],
        },
        include: details,
        orderBy: { updatedAt: 'desc' },
      }),
    ]);
    return {
      sports: await Promise.all(
        sports.map(async (sport) => {
          const programme = sport.teams.find((team) => team.kind === 'PROGRAMME');
          const hasTeams = sport.teams.some((team) => team.kind !== 'PROGRAMME');
          return {
            ...sportView(sport),
            ...(await this.storage.photo(sport)),
            hasTeams,
            programmeId: hasTeams ? null : (programme?.id ?? null),
            playsIn: players.find((player) => player.team.sportId === sport.id)?.team.name ?? null,
          };
        }),
      ),
      waiting: waiting.map(view),
    };
  }

  async teams(actor: Actor, sportId: string): Promise<SportTeams> {
    const { db, member } = await this.context.load(actor);
    const sport = await db.sport.findFirst({
      where: { id: sportId, isActive: true },
      include: {
        teams: {
          where: { deletedAt: null },
          // Youngest first.
          orderBy: [{ bornFrom: 'desc' }, { id: 'asc' }],
        },
      },
    });
    if (!sport) throw notFound('This sport is not available.');
    return {
      sport: { ...sportView(sport), ...(await this.storage.photo(sport)) },
      birthYear: member.birthDate.getUTCFullYear(),
      year: Number(sport.teams[0]?.season.slice(0, 4) ?? this.clock.now().getUTCFullYear()),
      teams: sport.teams.map(teamView),
    };
  }

  /** Who of the family can join this team, and why others can't. */
  async joinOptions(actor: Actor, teamId: string): Promise<JoinOptions> {
    const { db, club, people } = await this.context.circle(actor);
    const team = await this.findTeam(db, teamId);
    const today = todayIn(club.timezone, this.clock.now());
    const ids = people.map(({ member }) => member.id);
    const [inTeam, pending, taken] = await Promise.all([
      db.teamPlayer.findMany({ where: { teamId, memberId: { in: ids }, ...playing } }),
      db.teamRegistration.findMany({
        where: { teamId, memberId: { in: ids }, status: 'PENDING' },
      }),
      db.teamPlayer.count({ where: { teamId, ...playing } }),
    ]);
    const self = people[0]?.member as Member;
    return {
      sport: sportView(team.sport),
      team: teamView(team),
      people: people.map(({ member, relation }) => {
        const birthDate = isoDay(member.birthDate);
        const state: JoinState = inTeam.some((row) => row.memberId === member.id)
          ? 'ALREADY_IN_TEAM'
          : pending.some((row) => row.memberId === member.id)
            ? 'PENDING'
            : taken >= team.capacity
              ? 'TEAM_FULL'
              : wrongGender(team, member)
                ? 'OTHER_GENDER'
                : needsConsent(member, today)
                  ? 'NEEDS_CONSENT'
                  : 'OPEN';
        return {
          memberId: member.id,
          fullName: member.fullName,
          memberNo: member.membershipNo,
          birthDate,
          age: ageOn(today, birthDate),
          you: relation === null,
          state,
          outsideAgeGroup: outsideAgeGroup(team, birthDate),
          canConsent: canConsent(self, relation, today),
        };
      }),
    };
  }

  async register(actor: Actor, input: CreateRegistrationInput): Promise<Registration> {
    const { db, club, member: self, people } = await this.context.circle(actor);
    const person = people.find(({ member }) => member.id === input.memberId);
    if (!person) throw notFound('This person is not in your family.');
    const team = await this.findTeam(db, input.teamId);
    const { member, relation } = person;
    const today = todayIn(club.timezone, this.clock.now());
    if (wrongGender(team, member)) {
      throw new AppError('CONFLICT', 'This team is not for this player.');
    }
    const consentNow = needsConsent(member, today);
    if (consentNow && !(input.guardianConsent && canConsent(self, relation, today))) {
      throw new AppError('GUARDIAN_CONSENT_REQUIRED', 'A parent has to agree first.');
    }

    const { clubId, userId } = actor;
    const key = { teamId_memberId: { teamId: team.id, memberId: member.id } };
    const saved = await this.prisma.unscoped.$transaction(async (tx) => {
      await this.lockTeam(tx, clubId, team.id);
      await this.checkPlace(tx, team, member.id);
      const before = await tx.teamRegistration.findUnique({ where: key });
      if (before?.status === 'PENDING') return { id: before.id, repeated: true };
      if (consentNow) {
        await tx.member.update({
          where: { id: member.id },
          data: { guardianConsentAt: this.clock.now() },
        });
        await tx.auditLog.create({
          data: {
            clubId,
            actorId: userId,
            action: 'GUARDIAN_CONSENT_GIVEN',
            entity: 'member',
            entityId: member.id,
          },
        });
      }
      const request = {
        status: 'PENDING' as const,
        requestedById: userId,
        reviewerId: null,
        reviewedAt: null,
        reviewNote: null,
        outsideAgeGroup: outsideAgeGroup(team, isoDay(member.birthDate)),
        createdAt: this.clock.now(),
      };
      const row = await tx.teamRegistration.upsert({
        where: key,
        create: { ...request, clubId, teamId: team.id, memberId: member.id },
        update: request,
      });
      return { id: row.id, repeated: false };
    });
    const registration = await db.teamRegistration.findUniqueOrThrow({
      where: { id: saved.id },
      include: details,
    });
    if (!saved.repeated) {
      const body = `${member.fullName}, ${label(registration)}`;
      await this.notifier.send({
        clubId,
        userId,
        type: 'REGISTRATION',
        title: 'Registration request sent',
        body,
        deepLink: `/register/status/${registration.id}`,
      });
      await this.notifier.sendToAdmins({
        clubId,
        type: 'REGISTRATION',
        title: 'New registration request',
        body,
        deepLink: '/admin/players',
      });
    }
    return view(registration);
  }

  async get(actor: Actor, id: string): Promise<Registration> {
    const { db, member } = await this.context.load(actor);
    const registration = await db.teamRegistration.findFirst({
      where: { id, OR: [{ requestedById: actor.userId }, { memberId: member.id }] },
      include: details,
    });
    if (!registration) throw notFound('This request does not exist.');
    return view(registration);
  }

  async reviews(actor: Actor, { status, cursor, limit }: ReviewQuery) {
    const db = this.prisma.forClub(actor.clubId);
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({
      where: { id: actor.clubId },
    });
    const today = todayIn(club.timezone, this.clock.now());
    const rows = await db.teamRegistration.findMany({
      where: { status },
      include: { ...details, requestedBy: { include: { member: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    return {
      items: rows.slice(0, limit).map((row): RegistrationReview => {
        const birthDate = isoDay(row.member.birthDate);
        return {
          ...view(row),
          requestedBy: row.requestedBy.member?.fullName ?? row.requestedBy.email,
          birthDate,
          age: ageOn(today, birthDate),
          players: row.team._count.teamPlayers,
          capacity: row.team.capacity,
        };
      }),
      next: rows.length > limit ? (rows[limit - 1]?.id ?? null) : null,
    };
  }

  async review(actor: Actor, id: string, { approve, note }: ReviewInput): Promise<Registration> {
    const { clubId, userId } = actor;
    const db = this.prisma.forClub(clubId);
    const found = await db.teamRegistration.findFirst({ where: { id }, include: details });
    if (!found) throw notFound('This request does not exist.');
    const now = this.clock.now();
    await this.prisma.unscoped.$transaction(async (tx) => {
      await this.lockTeam(tx, clubId, found.teamId);
      const { count } = await tx.teamRegistration.updateMany({
        where: { id, clubId, status: 'PENDING' },
        data: {
          status: approve ? 'APPROVED' : 'REJECTED',
          reviewerId: userId,
          reviewedAt: now,
          reviewNote: note ?? null,
        },
      });
      if (count === 0) throw new AppError('CONFLICT', 'This request was already answered.');
      if (approve) {
        const { teamId, memberId } = found;
        await this.checkPlace(tx, found.team, memberId);
        const club = await tx.club.findUniqueOrThrow({ where: { id: clubId } });
        const joinedOn = new Date(todayIn(club.timezone, now));
        await tx.teamPlayer.upsert({
          where: { teamId_memberId: { teamId, memberId } },
          create: { clubId, teamId, memberId, joinedOn },
          update: { leftOn: null, joinedOn },
        });
      }
      await tx.auditLog.create({
        data: {
          clubId,
          actorId: userId,
          action: approve ? 'REGISTRATION_APPROVED' : 'REGISTRATION_REJECTED',
          entity: 'team_registration',
          entityId: id,
        },
      });
    });
    const people = new Set([found.requestedById, found.member.userId]);
    for (const person of people) {
      if (!person) continue;
      await this.notifier.send({
        clubId,
        userId: person,
        type: 'REGISTRATION',
        title: approve ? 'Registration approved' : 'Registration not accepted',
        body: `${found.member.fullName}, ${label(found)}`,
        deepLink: `/register/status/${id}`,
      });
    }
    return view(await db.teamRegistration.findUniqueOrThrow({ where: { id }, include: details }));
  }

  private async findTeam(
    db: Awaited<ReturnType<MemberContext['load']>>['db'],
    id: string,
  ): Promise<Team & { sport: Sport }> {
    const team = await db.team.findFirst({
      where: { id, deletedAt: null, sport: { isActive: true } },
      include: { sport: true },
    });
    if (!team) throw notFound('This team is not available.');
    return team;
  }

  /** Makes requests for one team wait for each other, so the last place is given once. */
  private lockTeam(tx: Prisma.TransactionClient, clubId: string, id: string) {
    return tx.$queryRaw`SELECT id FROM teams WHERE id = ${id} AND club_id = ${clubId} FOR UPDATE`;
  }

  private async checkPlace(tx: Prisma.TransactionClient, team: Team, memberId: string) {
    const inTeam = { teamId: team.id, ...playing };
    if (await tx.teamPlayer.findFirst({ where: { ...inTeam, memberId } })) {
      throw new AppError('ALREADY_IN_TEAM', 'This player is already in this team.');
    }
    if ((await tx.teamPlayer.count({ where: inTeam })) >= team.capacity) {
      throw new AppError('TEAM_FULL', 'This team is full.');
    }
  }
}

const notFound = (message: string) => new AppError('NOT_FOUND', message);

const wrongGender = (team: Team, member: Member) =>
  team.gender !== 'MIXED' && team.gender !== member.gender;

const isAdult = (member: Member, today: string) => ageOn(today, isoDay(member.birthDate)) >= ADULT;
const needsConsent = (member: Member, today: string) =>
  !isAdult(member, today) && !member.guardianConsentAt;
const canConsent = (self: Member, relation: FamilyRelation | null, today: string) =>
  isAdult(self, today) && (relation === 'SON' || relation === 'DAUGHTER');

const view = (row: Details): Registration => ({
  id: row.id,
  status: row.status,
  sport: sportView(row.team.sport),
  team: teamView(row.team),
  member: { fullName: row.member.fullName, memberNo: row.member.membershipNo },
  outsideAgeGroup: row.outsideAgeGroup,
  note: row.reviewNote,
  requestedAt: row.createdAt.toISOString(),
});
