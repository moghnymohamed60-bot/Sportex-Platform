import type {
  CoachMatch,
  CoachResults,
  RecordResultInput,
  ResultSaved,
  Standings,
  TeamRef,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { lockClub } from '../db/numbering';
import { PLAYED } from '../matches/league';
import { leagueView } from '../matches/league-view';
import { NotifierService } from '../notifications/notifier.service';
import { Database } from '../db/database';
import { CoachContext, rosterOf } from './coach-context';
import { leagueRow, matchesWithoutResult, matchRef, nextMatchOf, withOpponent } from './matches';

const RESULTS = 20;

export class ResultsService {
  constructor(
    private readonly prisma: Database,
    private readonly context: CoachContext,
    private readonly notifier: NotifierService,
  ) {}

  async overview(actor: Actor, teamId?: string): Promise<CoachResults> {
    const { db, team, base, now } = await this.context.forTeam(actor, teamId);
    if (!team) return { ...base, league: null, nextMatch: null, missing: [], results: [] };
    const [league, next, missing, results] = await Promise.all([
      leagueRow(db, team.id),
      nextMatchOf(db, team.id, now),
      matchesWithoutResult(db, team.id, now),
      db.match.findMany({
        where: { teamId: team.id, ...PLAYED },
        include: withOpponent,
        orderBy: { startsAt: 'desc' },
        take: RESULTS,
      }),
    ]);
    return {
      ...base,
      league,
      nextMatch: next && matchRef(next),
      missing: missing.map(matchRef),
      results: results.map((match) => ({
        ...matchRef(match),
        scoreFor: match.scoreFor as number,
        scoreAgainst: match.scoreAgainst as number,
      })),
    };
  }

  /** The same league page that the players see. */
  async standings(actor: Actor, teamId?: string): Promise<Standings & { team: TeamRef | null }> {
    const { db, team, teams, now } = await this.context.forTeam(actor, teamId);
    return {
      now: now.toISOString(),
      teams,
      team,
      league: team && (await leagueView(db, team, now)),
    };
  }

  private async load(actor: Actor, id: string) {
    const loaded = await this.context.load(actor);
    const match = await loaded.db.match.findFirst({
      where: {
        id,
        status: { not: 'CANCELLED' },
        teamId: { in: loaded.teams.map((team) => team.id) },
      },
      include: {
        ...withOpponent,
        competition: true,
        matchScorers: { orderBy: [{ points: 'desc' }, { id: 'asc' }] },
        playerStats: { where: { OR: [{ points: { gt: 0 } }, { assists: { gt: 0 } }] } },
      },
    });
    const team = loaded.teams.find(({ id: teamId }) => teamId === match?.teamId);
    if (!match || !team) throw new AppError('NOT_FOUND', 'This match was not found.');
    return { ...loaded, match, team, roster: await rosterOf(loaded.db, team.id) };
  }

  async match(actor: Actor, id: string): Promise<CoachMatch> {
    const { match, team, roster, now, today } = await this.load(actor, id);
    const { competition } = match;
    const known = new Set(roster.map((player) => player.id));
    const assistsOf = new Map(match.playerStats.map((row) => [row.playerId, row.assists]));
    const scored = new Set(match.matchScorers.map(({ playerId }) => playerId));
    const contributions = [
      ...match.matchScorers.map(({ playerId, points }) => ({ playerId, points })),
      ...match.playerStats
        .filter(({ playerId }) => !scored.has(playerId))
        .map(({ playerId }) => ({ playerId, points: 0 })),
    ].map((row) => ({ ...row, assists: assistsOf.get(row.playerId) ?? 0 }));
    return {
      now: now.toISOString(),
      today,
      team,
      match: {
        ...matchRef(match),
        scoreFor: match.scoreFor,
        scoreAgainst: match.scoreAgainst,
      },
      rule: competition && {
        win: competition.pointsWin,
        draw: competition.pointsDraw,
        loss: competition.pointsLoss,
      },
      scorers: contributions.filter(({ playerId }) => known.has(playerId)),
      playerOfMatchId:
        match.playerOfMatchId && known.has(match.playerOfMatchId) ? match.playerOfMatchId : null,
      note: match.teamNote,
      players: roster.map((player) => ({
        id: player.id,
        name: player.member.fullName,
        shirtNo: player.shirtNo,
      })),
    };
  }

  /** Records a result, or corrects one. The league table is computed from it. */
  async record(actor: Actor, id: string, input: RecordResultInput): Promise<ResultSaved> {
    const { db, match, team, roster } = await this.load(actor, id);
    const { clubId } = actor;
    const { scoreFor, scoreAgainst, scorers, playerOfMatchId } = input;
    const ids = roster.map((player) => player.id);
    const known = new Set(ids);
    if (
      [...scorers.map((s) => s.playerId), playerOfMatchId ?? ids[0]].some((p) => p && !known.has(p))
    )
      throw new AppError('VALIDATION_FAILED', 'Choose players from your team.');

    const note = input.note || null;
    const first = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const { status } = await tx.match.findUniqueOrThrow({ where: { id, clubId } });
      await tx.match.update({
        where: { id, clubId },
        data: {
          status: 'PLAYED',
          scoreFor,
          scoreAgainst,
          playerOfMatchId: playerOfMatchId ?? null,
          teamNote: note,
        },
      });
      // Someone who left the team keeps the points from this match.
      const ofRoster = { clubId, matchId: id, playerId: { in: ids } };
      await tx.matchScorer.deleteMany({ where: ofRoster });
      await tx.matchScorer.createMany({
        data: scorers
          .filter(({ points }) => points > 0)
          .map(({ playerId, points }) => ({ clubId, matchId: id, playerId, points })),
      });
      await tx.playerStat.updateMany({
        where: { ...ofRoster, playerId: { in: ids, notIn: scorers.map((s) => s.playerId) } },
        data: { points: 0 },
      });
      for (const { playerId, points, assists } of scorers) {
        await tx.playerStat.upsert({
          where: { matchId_playerId: { matchId: id, playerId } },
          create: { clubId, matchId: id, playerId, points, assists },
          update: { points, assists },
        });
      }
      return status !== 'PLAYED';
    });

    const outcome = scoreFor > scoreAgainst ? 'Won' : scoreFor < scoreAgainst ? 'Lost' : 'Drew';
    for (const { member } of roster) {
      if (!member.userId) continue;
      await this.notifier.send({
        clubId,
        userId: member.userId,
        type: 'MATCH',
        title: `${first ? '' : 'Corrected: '}${outcome} ${scoreFor}–${scoreAgainst} vs ${match.opponentName}`,
        body: note ?? `${team.name}: see the new standings`,
        deepLink: '/standings',
      });
    }
    return {
      match: { ...matchRef(match), scoreFor, scoreAgainst },
      league: await leagueRow(db, team.id),
    };
  }
}
