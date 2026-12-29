import {
  addDays,
  skillNames,
  todayIn,
  weekStart,
  type Dashboard,
  type Schedule,
  type Standings,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { leagueOf, leagueTable, PLAYED, type PlayedRow, resultOf } from '../matches/league';
import { COUNTED, percentOf } from './player-numbers';
import { isoDay, MemberContext, pickPlayer, teamRef } from './member-context';
import { nextSessions, sessionsBetween } from './sessions';

const RATED_MATCHES = 6;
const LAST_GAMES = 5;
const UP_NEXT = 3;
const SCORERS = 8;

const average = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export class TrainingService {
  constructor(
    private readonly context: MemberContext,
    private readonly clock: Clock,
  ) {}

  async schedule(actor: Actor, day?: string): Promise<Schedule> {
    const now = this.clock.now();
    const { db, club, players, teams } = await this.context.load(actor);
    const today = todayIn(club.timezone, now);
    const from = weekStart(day ?? today);
    const sessions = await sessionsBetween(
      db,
      players.map((p) => p.teamId),
      from,
      addDays(from, 6),
      club.timezone,
    );
    return {
      now: now.toISOString(),
      today,
      teams,
      days: [0, 1, 2, 3, 4, 5, 6].map((index) => {
        const date = addDays(from, index);
        return {
          day: date,
          sessions: sessions.filter((s) => todayIn(club.timezone, new Date(s.startsAt)) === date),
        };
      }),
    };
  }

  async dashboard(actor: Actor, teamId?: string): Promise<Dashboard> {
    const now = this.clock.now();
    const { db, club, member, players, teams } = await this.context.load(actor);
    const today = todayIn(club.timezone, now);
    const base = { now: now.toISOString(), today, teams };
    const player = pickPlayer(players, teamId);
    if (!player) return { ...base, player: null };

    const ofPlayer = { playerId: player.id };
    const [attendance, stats, skills, comment, upNext] = await Promise.all([
      db.attendance.findMany({
        where: { ...ofPlayer, ...COUNTED },
        include: { session: { select: { startsAt: true } } },
      }),
      db.playerStat.findMany({
        where: { ...ofPlayer, match: PLAYED },
        include: { match: true },
        orderBy: { match: { startsAt: 'desc' } },
      }),
      db.playerSkill.findMany({
        where: { ...ofPlayer, month: { lte: now } },
        orderBy: { month: 'desc' },
        take: 2,
      }),
      db.coachComment.findFirst({
        where: ofPlayer,
        include: { coach: true },
        orderBy: { createdAt: 'desc' },
      }),
      nextSessions(db, [player.teamId], now, UP_NEXT),
    ]);

    const monthOf = (date: Date) => `${todayIn(club.timezone, date).slice(0, 7)}-01`;
    const months = new Map<string, { attended: number; total: number }>();
    for (const row of attendance) {
      const month = monthOf(row.session.startsAt);
      const count = months.get(month) ?? { attended: 0, total: 0 };
      count.total += 1;
      if (row.status === 'ATTENDED') count.attended += 1;
      months.set(month, count);
    }
    const attended = attendance.filter((row) => row.status === 'ATTENDED').length;

    const rated = stats.flatMap(({ match, ratingPercent }) =>
      ratingPercent === null ? [] : [{ match, percent: ratingPercent }],
    );
    const lastRated = rated.slice(0, RATED_MATCHES);
    const averageIn = (month: string) =>
      average(rated.filter((r) => monthOf(r.match.startsAt) === month).map((r) => r.percent));
    const thisMonth = `${today.slice(0, 7)}-01`;
    const lastMonth = `${addDays(thisMonth, -1).slice(0, 7)}-01`;
    const current = averageIn(thisMonth);
    const previous = averageIn(lastMonth);
    const averageRating = average(lastRated.map((r) => r.percent));

    const [skill, skillBefore] = skills;
    return {
      ...base,
      player: {
        team: teamRef(player),
        fullName: member.fullName,
        position: player.position,
        shirtNo: player.shirtNo,
        joinedOn: isoDay(player.joinedOn),
        attendance: {
          attended,
          total: attendance.length,
          percent: percentOf(attended, attendance.length),
          months: [...months]
            .map(([month, count]) => ({ month, ...count }))
            .sort((a, b) => a.month.localeCompare(b.month)),
        },
        ratings: lastRated.toReversed().map(({ match, percent }) => ({
          id: match.id,
          opponent: match.opponentName,
          startsAt: match.startsAt.toISOString(),
          percent,
        })),
        averageRating: averageRating === null ? null : Math.round(averageRating),
        ratingChange:
          current === null || previous === null
            ? null
            : { points: Math.round(current - previous), since: lastMonth },
        skills: skill
          ? {
              month: isoDay(skill.month),
              previousMonth: skillBefore ? isoDay(skillBefore.month) : null,
              items: skillNames.map((name) => ({
                name,
                percent: skill[name],
                change: skillBefore ? skill[name] - skillBefore[name] : null,
              })),
            }
          : null,
        feedback: comment && {
          body: comment.body,
          coach: comment.coach.fullName,
          createdAt: comment.createdAt.toISOString(),
        },
        lastGames: stats.slice(0, LAST_GAMES).map(({ match, points, assists }) => ({
          ...resultOf(match as PlayedRow),
          points,
          assists,
        })),
        upNext,
      },
    };
  }

  async standings(actor: Actor, teamId?: string): Promise<Standings> {
    const now = this.clock.now();
    const { db, member, players, teams } = await this.context.load(actor);
    const base = { now: now.toISOString(), teams };
    const player = pickPlayer(players, teamId);
    const own = player && (await leagueOf(db, player.teamId));
    if (!own) return { ...base, league: null };

    const { competition } = own;
    const inLeague = { competitionId: competition.id };
    const ourMatches = { ...inLeague, teamId: player.teamId };
    const [table, next, last] = await Promise.all([
      leagueTable(db, competition),
      db.match.findFirst({
        where: { ...ourMatches, status: 'SCHEDULED', startsAt: { gt: now } },
        orderBy: { startsAt: 'asc' },
      }),
      db.match.findMany({
        where: { ...ourMatches, ...PLAYED },
        include: { matchScorers: { include: { player: { include: { member: true } } } } },
        orderBy: { startsAt: 'desc' },
        take: LAST_GAMES,
      }),
    ]);
    const lastMeeting =
      next?.opponentEntryId &&
      (await db.match.findFirst({
        where: { ...ourMatches, ...PLAYED, opponentEntryId: next.opponentEntryId },
        orderBy: { startsAt: 'desc' },
      }));

    const scorers = new Map<string, NonNullable<Standings['league']>['scorers'][number]>();
    for (const row of last.flatMap((match) => match.matchScorers)) {
      const known = scorers.get(row.playerId);
      if (known) known.points += row.points;
      else {
        scorers.set(row.playerId, {
          playerId: row.playerId,
          name: row.player.member.fullName,
          position: row.player.position,
          points: row.points,
          you: row.player.memberId === member.id,
        });
      }
    }
    return {
      ...base,
      league: {
        team: teamRef(player),
        name: competition.name,
        season: competition.season,
        playoffPlaces: competition.playoffPlaces,
        relegationPlaces: competition.relegationPlaces,
        pointsWin: competition.pointsWin,
        table: table.map((row) => ({ ...row, own: row.entryId === own.id })),
        nextMatch: next && {
          startsAt: next.startsAt.toISOString(),
          location: next.location,
          venue: next.venue,
          round: next.round,
          opponent: next.opponentName,
          opponentEntryId: next.opponentEntryId,
          lastMeeting: lastMeeting ? resultOf(lastMeeting as PlayedRow) : null,
        },
        results: last.map((match) => {
          const [top] = match.matchScorers.toSorted((a, b) => b.points - a.points);
          return {
            ...resultOf(match as PlayedRow),
            topScorer: top ? { name: top.player.member.fullName, points: top.points } : null,
          };
        }),
        scorers: [...scorers.values()]
          .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
          .slice(0, SCORERS),
      },
    };
  }
}
