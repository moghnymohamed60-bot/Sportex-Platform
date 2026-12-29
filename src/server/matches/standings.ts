export interface StandingsEntry {
  id: string;
  name: string;
  /** Set when the entry is a team of this club. */
  teamId: string | null;
  baseWon: number;
  baseDrawn: number;
  baseLost: number;
  baseFor: number;
  baseAgainst: number;
}

/** A stored match, seen from the club team's side. */
export interface PlayedMatch {
  teamId: string;
  opponentEntryId: string | null;
  scoreFor: number;
  scoreAgainst: number;
}

export interface PointsRule {
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
}

export interface StandingsRow {
  position: number;
  entryId: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  pointsFor: number;
  pointsAgainst: number;
  difference: number;
  points: number;
}

/** Builds the league table: base results plus stored matches, by points, difference, then scored. */
export function computeStandings(
  entries: StandingsEntry[],
  matches: PlayedMatch[],
  rule: PointsRule,
): StandingsRow[] {
  const rows = entries.map((entry) => {
    const row = {
      won: entry.baseWon,
      drawn: entry.baseDrawn,
      lost: entry.baseLost,
      pointsFor: entry.baseFor,
      pointsAgainst: entry.baseAgainst,
    };
    const add = (scored: number, conceded: number) => {
      row.pointsFor += scored;
      row.pointsAgainst += conceded;
      if (scored > conceded) row.won += 1;
      else if (scored < conceded) row.lost += 1;
      else row.drawn += 1;
    };
    for (const m of matches) {
      if (entry.teamId === m.teamId) add(m.scoreFor, m.scoreAgainst);
      if (entry.id === m.opponentEntryId) add(m.scoreAgainst, m.scoreFor);
    }
    return {
      entryId: entry.id,
      name: entry.name,
      played: row.won + row.drawn + row.lost,
      ...row,
      difference: row.pointsFor - row.pointsAgainst,
      points: row.won * rule.pointsWin + row.drawn * rule.pointsDraw + row.lost * rule.pointsLoss,
    };
  });
  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.difference - a.difference ||
      b.pointsFor - a.pointsFor ||
      a.name.localeCompare(b.name),
  );
  return rows.map((row, i) => ({ position: i + 1, ...row }));
}
