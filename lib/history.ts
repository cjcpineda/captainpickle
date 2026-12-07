/** Players' CPL history: which division and team they played for each season, and how they did. */
import { all, batch, stmt } from "./db.ts";
import type { Gender } from "./rules.ts";

export type PlayerSeason = {
  cplPlayerId: string;
  name: string;
  gender: Gender | null;
  season: string;
  divisionId: string;
  division: string;
  team: string;
  isCaptain: boolean;
  wins: number;
  losses: number;
};

const CHUNK = 100; // statements per D1 batch

/** Saves (or refreshes) one season's records. A season's row is updated while it's being played. */
export async function savePlayerSeasons(rows: PlayerSeason[]) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    await batch(
      rows.slice(i, i + CHUNK).map((r) =>
        stmt(
          `INSERT INTO player_seasons (cpl_player_id, division_id, team, name, gender, season, division, is_captain, wins, losses)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (cpl_player_id, division_id, team) DO UPDATE SET
             name = excluded.name, gender = excluded.gender, season = excluded.season, division = excluded.division,
             is_captain = excluded.is_captain, wins = excluded.wins, losses = excluded.losses`,
          r.cplPlayerId, r.divisionId, r.team, r.name, r.gender, r.season, r.division, r.isCaptain ? 1 : 0, r.wins, r.losses,
        ),
      ),
    );
  }
}

/** Divisions whose players' records are already saved. */
export async function savedHistoryDivisions(): Promise<Set<string>> {
  const rows = await all<{ id: string }>("SELECT DISTINCT division_id AS id FROM player_seasons");
  return new Set(rows.map((r) => r.id));
}

/** Past seasons for the given CPL players, leaving out the division they're playing in now. Newest first. */
export async function playerHistory(cplPlayerIds: string[], currentDivisionId: string): Promise<PlayerSeason[]> {
  if (cplPlayerIds.length === 0) return [];
  const rows = await all<Omit<PlayerSeason, "isCaptain"> & { isCaptain: number }>(
    `SELECT cpl_player_id AS cplPlayerId, name, gender, season, division_id AS divisionId, division, team,
            is_captain AS isCaptain, wins, losses
       FROM player_seasons
       WHERE division_id != ? AND cpl_player_id IN (SELECT value FROM json_each(?))
       ORDER BY season DESC, division`,
    currentDivisionId,
    JSON.stringify(cplPlayerIds),
  );
  return rows.map((r) => ({ ...r, isCaptain: r.isCaptain === 1 }));
}
