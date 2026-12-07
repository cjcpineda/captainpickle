/** The next match's rosters and lineups, as posted on CPL. Refreshed on every sync. */
import { getMeta, setMeta } from "./db.ts";
import type { Matchup, MatchupDetail } from "./cpl.ts";

export type RosterSpot = { name: string; ranking: number | null; isCaptain: boolean };

export type LineupGame = {
  round: number;
  format: string; // "mixed", "female" or "male"
  ours: [string, string] | null; // null until that side posts its lineup
  theirs: [string, string] | null;
};

export type NextLineup = {
  playOn: string;
  opponent: string;
  ours: RosterSpot[];
  theirs: RosterSpot[];
  games: LineupGame[];
};

/** Builds the lineup from CPL's match sheet, from our side of the net. */
export function toNextLineup(m: Matchup, detail: MatchupDetail, team: string): NextLineup {
  const weAreHome = m.homeName === team;
  const ourTeamId = weAreHome ? detail.matchup.homeTeamId : detail.matchup.awayTeamId;
  const name = new Map(detail.matchupPlayerStats.map((p) => [p.playerId, `${p.firstName} ${p.lastName}`.trim()]));
  const pair = (a: string, b: string): [string, string] | null => (name.has(a) && name.has(b) ? [name.get(a)!, name.get(b)!] : null);

  const roster = (ours: boolean): RosterSpot[] =>
    detail.matchupPlayerStats
      .filter((p) => (p.teamId === ourTeamId) === ours)
      .map((p) => ({ name: name.get(p.playerId)!, ranking: p.ranking, isCaptain: p.isCaptain }))
      .sort((a, b) => (a.ranking ?? Infinity) - (b.ranking ?? Infinity));

  const games = [...detail.lineups.lineups]
    .sort((a, b) => a.gameNumber - b.gameNumber)
    .map((g) => {
      const home = pair(g.homePlayerId1, g.homePlayerId2);
      const away = pair(g.awayPlayerId1, g.awayPlayerId2);
      return {
        round: Math.floor(g.gameNumber / 4) + 1,
        format: g.matchType,
        ours: weAreHome ? home : away,
        theirs: weAreHome ? away : home,
      };
    });

  return {
    playOn: m.scheduledTime.slice(0, 10),
    opponent: weAreHome ? m.awayName : m.homeName,
    ours: roster(true),
    theirs: roster(false),
    games,
  };
}

const key = (teamId: number) => `cpl_next_lineup:${teamId}`;

export async function saveNextLineup(teamId: number, lineup: NextLineup | null) {
  await setMeta(key(teamId), JSON.stringify(lineup));
}

export async function nextLineup(teamId: number): Promise<NextLineup | null> {
  const saved = await getMeta(key(teamId));
  return saved ? (JSON.parse(saved) as NextLineup | null) : null;
}
