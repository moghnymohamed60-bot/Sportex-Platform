import { type MyData, todayIn } from '@/shared';
import type { Actor } from '../auth/actor';
import { AuthService } from '../auth/auth.service';
import { Clock } from '../clock';
import type { Member } from '../../generated/mysql/client';
import { logRead, planView } from '../medical/medical-views';
import type { ClubClient } from '../db/for-club';
import { Database } from '../db/database';
import { isoDay, MemberContext } from './member-context';

type Rows = MyData['people'][number]['sections'][string];

/** Everything the club keeps about a member, for the right to a copy in law 151 of 2020. */
export class ExportService {
  constructor(
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly auth: AuthService,
    private readonly clock: Clock,
  ) {}

  async export(actor: Actor, password: string): Promise<MyData> {
    await this.auth.confirmPassword(actor.userId, password);
    const { db, club } = await this.context.load(actor);
    const people = await this.context.wards(actor, todayIn(club.timezone, this.clock.now()));
    const at = clock(club.timezone);
    await logRead(db, actor, 'medical_list', undefined, { export: people.map(({ id }) => id) });
    return {
      club: club.name,
      createdAt: this.clock.now().toISOString(),
      people: await Promise.all(
        people.map(async (member) => ({
          name: member.fullName,
          sections: {
            ...(member.userId === actor.userId ? await this.account(actor, at) : {}),
            ...(await this.person(db, member, at)),
          },
        })),
      ),
    };
  }

  private async account(actor: Actor, at: Format) {
    const user = await this.prisma.unscoped.user.findUniqueOrThrow({
      where: { id: actor.userId },
      include: { notifications: { orderBy: { id: 'asc' } } },
    });
    return {
      account: [
        {
          email: user.email,
          createdAt: at(user.createdAt),
          lastLoginAt: at(user.lastLoginAt),
          twoStep: user.twoStep,
        },
      ],
      notifications: user.notifications.map((row) => ({
        date: at(row.createdAt),
        title: row.title,
        text: row.body,
      })),
    } satisfies Record<string, Rows>;
  }

  private async person(db: ClubClient, member: Member, at: Format) {
    const mine = { where: { memberId: member.id }, orderBy: { id: 'asc' } } as const;
    const ofPlayer = {
      where: { player: { memberId: member.id } },
      orderBy: { id: 'asc' },
    } as const;
    const [
      family,
      memberships,
      payments,
      bookings,
      trips,
      visitors,
      registrations,
      teams,
      documents,
      switches,
      attendance,
      ratings,
      stats,
      skills,
      comments,
      reports,
      cases,
      clearances,
    ] = await Promise.all([
      db.familyLink.findMany({
        where: { ownerId: member.id },
        include: { member: true },
        orderBy: { id: 'asc' },
      }),
      db.membership.findMany({ ...mine, include: { plan: true } }),
      db.payment.findMany({ ...mine, include: { refunds: true } }),
      db.booking.findMany({ ...mine, include: { court: true } }),
      db.tripBooking.findMany({ ...mine, include: { trip: true } }),
      db.visitorInvite.findMany(mine),
      db.teamRegistration.findMany({ ...mine, include: { team: { include: { sport: true } } } }),
      db.teamPlayer.findMany({ ...mine, include: { team: { include: { sport: true } } } }),
      db.document.findMany({
        where: { ownerId: member.id, deletedAt: null },
        orderBy: { id: 'asc' },
      }),
      db.membershipSwitchRequest.findMany(mine),
      db.attendance.findMany({ ...ofPlayer, include: { session: true } }),
      db.playerRating.findMany({ ...ofPlayer, include: { session: true, ratedBy: true } }),
      db.playerStat.findMany({ ...ofPlayer, include: { match: true } }),
      db.playerSkill.findMany(ofPlayer),
      db.coachComment.findMany({ ...ofPlayer, include: { coach: true } }),
      db.injuryReport.findMany({ ...ofPlayer, include: { coach: true } }),
      db.medicalCase.findMany({
        ...mine,
        include: {
          doctor: true,
          questions: { orderBy: { id: 'asc' } },
          files: { where: { status: 'READY' }, orderBy: { id: 'asc' } },
          recoveryPlans: { where: { sentAt: { not: null } }, orderBy: { id: 'asc' } },
        },
      }),
      db.clearance.findMany(mine),
    ]);
    const money = (piastres: number) => piastres / 100;
    const team = (row: { team: { name: string; sport: { name: string } } }) =>
      `${row.team.sport.name}, ${row.team.name}`;
    return {
      details: [
        {
          name: member.fullName,
          nameAr: member.fullNameAr,
          membershipNo: member.membershipNo,
          nationalId: member.nationalId,
          birthDate: isoDay(member.birthDate),
          gender: member.gender,
          email: member.email,
          phone: member.phone,
          type: member.type,
          memberSince: isoDay(member.memberSince),
          photo: member.photoKey !== null,
          guardianConsent: at(member.guardianConsentAt),
        },
      ],
      family: family.map((row) => ({ name: row.member.fullName, relation: row.relation })),
      memberships: memberships.map((row) => ({
        plan: row.plan.name,
        from: isoDay(row.startsOn),
        until: isoDay(row.endsOn),
        status: row.status,
      })),
      switches: switches.map((row) => ({
        reference: row.reference,
        date: at(row.createdAt),
        status: row.status,
        note: row.reviewNote,
      })),
      documents: documents.map((row) => ({
        type: row.type,
        file: row.fileName,
        date: at(row.createdAt),
        status: row.status,
      })),
      payments: payments.map((row) => ({
        date: at(row.paidAt ?? row.createdAt),
        text: row.description,
        amount: money(row.amountPiastres),
        refunded: money(row.refunds.reduce((sum, refund) => sum + refund.amountPiastres, 0)),
        method: row.method,
        status: row.status,
      })),
      bookings: bookings.map((row) => ({
        court: row.court.name,
        from: at(row.startsAt),
        until: at(row.endsAt),
        price: money(row.pricePiastres),
        status: row.status,
      })),
      trips: trips.map((row) => ({
        trip: row.trip.title,
        date: at(row.trip.startsAt),
        people: row.people,
        price: money(row.totalPiastres),
        status: row.status,
      })),
      visitors: visitors.map((row) => ({
        reference: row.reference,
        name: row.visitorName,
        birthDate: isoDay(row.visitorBirthDate),
        phone: row.visitorPhone,
        date: isoDay(row.visitDate),
        status: row.status,
      })),
      registrations: registrations.map((row) => ({
        team: team(row),
        date: at(row.createdAt),
        status: row.status,
        note: row.reviewNote,
      })),
      teams: teams.map((row) => ({
        team: team(row),
        season: row.team.season,
        shirtNo: row.shirtNo,
        position: row.position,
        from: isoDay(row.joinedOn),
        until: row.leftOn && isoDay(row.leftOn),
      })),
      attendance: attendance.map((row) => ({
        session: row.session.title,
        date: at(row.session.startsAt),
        status: row.status,
      })),
      ratings: ratings.map((row) => ({
        session: row.session.title,
        date: at(row.session.startsAt),
        effort: row.effort,
        skill: row.skill,
        teamwork: row.teamwork,
        by: row.ratedBy.fullName,
      })),
      matches: stats.map((row) => ({
        opponent: row.match.opponentName,
        date: at(row.match.startsAt),
        rating: row.ratingPercent,
        minutes: row.minutes,
        points: row.points,
        rebounds: row.rebounds,
        assists: row.assists,
        steals: row.steals,
        turnovers: row.turnovers,
        fieldGoals: `${row.fieldGoalsMade} / ${row.fieldGoalsTried}`,
        threes: `${row.threesMade} / ${row.threesTried}`,
        freeThrows: `${row.freeThrowsMade} / ${row.freeThrowsTried}`,
      })),
      skills: skills.map((row) => ({
        month: isoDay(row.month).slice(0, 7),
        attacking: row.attacking,
        defending: row.defending,
        passing: row.passing,
        fitness: row.fitness,
        teamwork: row.teamwork,
      })),
      comments: comments.map((row) => ({
        date: at(row.createdAt),
        text: row.body,
        by: row.coach.fullName,
      })),
      injuries: reports.map((row) => ({
        date: at(row.happenedAt),
        bodyArea: row.bodyArea,
        side: row.side,
        painLevel: row.painLevel,
        text: row.description,
        by: row.coach.fullName,
      })),
      medicalCases: cases.map((row) => ({
        from: at(row.createdAt),
        until: at(row.closedAt),
        diagnosis: row.diagnosis,
        severity: row.severity,
        files: row.files.map(({ fileName }) => fileName).join(', '),
        by: row.doctor.fullName,
      })),
      recoveryPlans: cases.flatMap((row) =>
        row.recoveryPlans.map((plan) => {
          const { sections, ...view } = planView(plan);
          return {
            title: view.title,
            text: view.summary,
            date: at(plan.sentAt),
            from: view.startsOn,
            returnOn: view.returnOn,
            steps: sections.roadmap.map((step) => step.title).join(', '),
            tasks: sections.treatment.map((task) => task.title).join(', '),
            avoid: sections.avoid.join(', '),
          };
        }),
      ),
      medicalQuestions: cases.flatMap((row) =>
        row.questions.map(({ question, answer, createdAt }) => ({
          date: at(createdAt),
          question,
          answer,
        })),
      ),
      clearances: clearances.map((row) => ({ date: at(row.effectiveAt), status: row.status })),
    } satisfies Record<string, Rows>;
  }
}

type Format = ReturnType<typeof clock>;
/** A moment as the clock at the club shows it, such as 2026-12-05 09:41. */
const clock = (timeZone: string) => {
  const format = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  });
  return (date: Date | null) => date && format.format(date);
};
