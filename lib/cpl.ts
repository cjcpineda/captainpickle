/**
 * Cross Club Pickleball League sync.
 *
 * crossclubpickleball.com is a single-page app; its data comes from a public, read-only JSON API
 * (the same requests a browser makes when you open the Lineups and Playoffs pages). We pull:
 *   - our upcoming schedule, regular season and playoff bracket alike, which becomes the fixtures table, and
 *   - every completed match involving us or an upcoming opponent, game by game, for scouting, and
 *   - our players' official season records from the league's Players page.
 * Matches already imported are never fetched again, so routine syncs make only a few requests.
 */
import { getMeta, setMeta } from "./db.ts";
import { leagueToday } from "./deadline.ts";
import { savedHistoryDivisions, savePlayerSeasons } from "./history.ts";
import { saveNextLineup, toNextLineup } from "./lineup.ts";
import {
  deleteManualCopies,
  importedCplIds,
  fillPlayerGenders,
  insertMatch,
  removeOrphanPlayers,
  replaceUpcomingFixtures,
  upsertTeam,
  type FixtureInput,
  type MatchInput,
  type Team,
} from "./repo.ts";
import type { Gender } from "./rules.ts";

/** CPL runs two leagues on the same API: mixed, and gender leagues (separate men's and women's divisions). */
export type League = "mixed" | "gender";
const API: Record<League, string> = {
  mixed: "https://cplsecureapiproxy.azurewebsites.net/api/CPLSecureApiProxy/v0/api",
  gender: "https://cplsecureapiproxy.azurewebsites.net/api/CPLSecureApiProxy/gender/v0/api",
};
const PAUSE_MS = 300; // between match downloads, to go easy on the league's server

export type Matchup = {
  matchupId: string;
  scheduledTime: string; // local league time, e.g. 2026-10-29T19:30:00
  homeName: string;
  awayName: string;
  endResult: string | null;
  address: string | null;
};

export type MatchupDetail = {
  matchupPlayerStats: {
    playerId: string;
    firstName: string;
    lastName: string;
    gender: string;
    teamId: string;
    ranking: number | null;
    isCaptain: boolean;
  }[];
  matchup: { homeTeamId: string; awayTeamId: string };
  lineups: {
    lineups: {
      gameNumber: number;
      matchType: string; // "mixed", "female" or "male"
      homePlayerId1: string; // the ids are empty until that team posts its lineup
      homePlayerId2: string;
      awayPlayerId1: string;
      awayPlayerId2: string;
      homeScore: number;
      awayScore: number;
    }[];
  };
};

type CplPlayer = {
  playerId: string;
  firstName: string;
  lastName: string;
  gender: string;
  teamName: string;
  isCaptain: boolean;
  wins: number;
  losses: number;
};

/** A player's official CPL season record, as shown on crossclubpickleball.com/leagues/players. */
export type CplPlayerRecord = { name: string; gender: Gender | null; wins: number; losses: number };

/** The same record for any player in the division, with their team and CPL player id. */
export type DivisionPlayerRecord = CplPlayerRecord & { id: string; team: string };

/** One opponent one of our players faced in one league game. */
export type FacedOpponent = { player: string; opponent: string; opponentTeam: string };

type Region = {
  location: string;
  divisions: { divisionId: string; divisionName: string; seasonNumber: number; seasonYear: number }[];
};

/** A CPL division, named the way the league site shows it ("NJ / PA 4.0 Womens"), with its league and season. */
export type Division = { id: string; name: string; location: string; season: string; league: League };

export type SyncResult = { division: string; fixtures: number; imported: number };

/** Syncs one team from its own CPL division: schedule, players' records, and match sheets. */
export async function syncFromCpl(ourTeam: Team): Promise<SyncResult> {
  const { divisionId, name: team } = ourTeam;
  const found = (await divisions()).find((d) => d.id === divisionId);
  if (!found) throw new Error(`CPL division ${divisionId} not found.`);
  const { name: division, league } = found;
  if (division !== ourTeam.division) await upsertTeam(team, divisionId, division);

  const matchups = await divisionMatchups(found);
  const ours = matchups.filter((m) => m.homeName === team || m.awayName === team);
  const today = leagueToday();

  const upcoming: FixtureInput[] = ours
    .filter((m) => !m.endResult && m.scheduledTime.slice(0, 10) >= today)
    .map((m) => ({
      opponent: m.homeName === team ? m.awayName : m.homeName,
      playOn: m.scheduledTime.slice(0, 10),
      startTime: m.scheduledTime.slice(11, 16),
      isHome: m.homeName === team,
      division,
      location: m.address,
    }));
  await replaceUpcomingFixtures({ ...ourTeam, division }, today, upcoming);

  // The next match's rosters and lineups, as posted on CPL so far.
  const next = ours
    .filter((m) => !m.endResult && m.scheduledTime.slice(0, 10) >= today)
    .sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime))[0];
  const nextDetail = next && (await get<MatchupDetail>(league, `/divisions/${divisionId}/matchups/${next.matchupId}`));
  await saveNextLineup(ourTeam.id, next && nextDetail ? toNextLineup(next, nextDetail, team) : null);

  // Every player in the division: ours for the records table, everyone's to rate the opponents we faced.
  const everyone: DivisionPlayerRecord[] = (await get<CplPlayer[]>(league, `/divisions/${divisionId}/players`)).map((p) => ({
    id: p.playerId,
    name: `${p.firstName} ${p.lastName}`.trim(),
    team: p.teamName,
    gender: toGender(p.gender),
    wins: p.wins,
    losses: p.losses,
  }));
  const records: CplPlayerRecord[] = everyone.filter((p) => p.team === team).map(({ team, id, ...p }) => p);
  await setMeta(playerRecordsKey(ourTeam.id), JSON.stringify(records));
  await setMeta(divisionRecordsKey(divisionId), JSON.stringify(everyone));
  await removeOrphanPlayers(ourTeam.id);
  await fillPlayerGenders(ourTeam.id, records);

  const scouted = new Set([team, ...upcoming.map((f) => f.opponent)]);
  const known = await importedCplIds();
  const toImport = matchups.filter(
    (m) => m.endResult && !known.has(m.matchupId) && (scouted.has(m.homeName) || scouted.has(m.awayName)),
  );

  for (const m of toImport) {
    const detail = await get<MatchupDetail>(league, `/divisions/${divisionId}/matchups/${m.matchupId}`);
    const match = toMatch(m, detail, divisionId);
    await deleteManualCopies(match.home, match.away, match.playedOn, divisionId);
    try {
      await insertMatch(match);
    } catch (err) {
      // Another sync running at the same time (the cron, or a captain's Sync now) saved it first.
      if (!String(err).includes("UNIQUE constraint failed: matches.cpl_id")) throw err;
    }
    await new Promise((r) => setTimeout(r, PAUSE_MS));
  }

  await setMeta("cpl_synced_at", new Date().toISOString());
  return { division, fixtures: upcoming.length, imported: toImport.length };
}

/**
 * Every matchup in a division: the regular season plus the playoff bracket. The league lists
 * playoff games separately (what its Playoffs page reads); later rounds appear once they're set.
 */
async function divisionMatchups({ id, league }: Division): Promise<Matchup[]> {
  const [season, playoffs] = await Promise.all([
    get<Matchup[]>(league, `/divisions/${id}/matchups`),
    get<Matchup[]>(league, `/divisions/${id}/matchups?playoffs=true`),
  ]);
  const seen = new Set(season.map((m) => m.matchupId));
  return [...season, ...playoffs.filter((m) => !seen.has(m.matchupId))];
}

export const lastSyncedAt = () => getMeta("cpl_synced_at");

/** Our players' CPL season records from the last sync (empty until the first sync). */
export async function cplPlayerRecords(teamId: number): Promise<CplPlayerRecord[]> {
  const saved = await getMeta(playerRecordsKey(teamId));
  return saved ? (JSON.parse(saved) as CplPlayerRecord[]) : [];
}

const playerRecordsKey = (teamId: number) => `cpl_player_records:${teamId}`;

/** Every player's CPL season record in a division, from the last sync. */
export async function divisionPlayerRecords(divisionId: string): Promise<DivisionPlayerRecord[]> {
  const saved = await getMeta(divisionRecordsKey(divisionId));
  return saved ? (JSON.parse(saved) as DivisionPlayerRecord[]) : [];
}

const divisionRecordsKey = (divisionId: string) => `cpl_division_records:${divisionId}`;

/**
 * Strength of schedule: for each of our players, the average season win rate of the opponents
 * they faced in league games (0–1). Higher means they were sent out against tougher pairs.
 * Keyed by lower-case player name. Opponents with no record on file are skipped.
 */
export function opponentStrength(faced: FacedOpponent[], records: Omit<DivisionPlayerRecord, "id">[]): Map<string, number> {
  const rateOf = new Map(
    records.filter((r) => r.wins + r.losses > 0).map((r) => [`${r.team}|${r.name}`.toLowerCase(), r.wins / (r.wins + r.losses)]),
  );
  const rates = Map.groupBy(
    faced.flatMap((f) => {
      const rate = rateOf.get(`${f.opponentTeam}|${f.opponent}`.toLowerCase());
      return rate === undefined ? [] : [{ player: f.player, rate }];
    }),
    (f) => f.player.toLowerCase(),
  );
  return new Map([...rates].map(([player, list]) => [player, list.reduce((sum, f) => sum + f.rate, 0) / list.length]));
}

function toMatch(m: Matchup, detail: MatchupDetail, divisionId: string): MatchInput {
  const teamName = (teamId: string) => (teamId === detail.matchup.homeTeamId ? m.homeName : m.awayName);
  const players = new Map(
    detail.matchupPlayerStats.map((p) => [
      p.playerId,
      { name: `${p.firstName} ${p.lastName}`.trim(), team: teamName(p.teamId), gender: toGender(p.gender) },
    ]),
  );
  const name = (id: string) => players.get(id)!.name;
  // Forfeited games come back scored 0-1 with no players attached; they say nothing about anyone.
  const played = (g: MatchupDetail["lineups"]["lineups"][number]) =>
    [g.homePlayerId1, g.homePlayerId2, g.awayPlayerId1, g.awayPlayerId2].every((id) => players.has(id));

  return {
    kind: "league",
    divisionId,
    playedOn: m.scheduledTime.slice(0, 10),
    home: m.homeName,
    away: m.awayName,
    source: "CPL",
    cplId: m.matchupId,
    players: [...players.values()],
    games: detail.lineups.lineups
      .filter(played)
      .sort((a, b) => a.gameNumber - b.gameNumber)
      .map((g) => ({
        round: Math.floor(g.gameNumber / 4) + 1,
        a: [name(g.homePlayerId1), name(g.homePlayerId2)],
        b: [name(g.awayPlayerId1), name(g.awayPlayerId2)],
        scoreA: g.homeScore,
        scoreB: g.awayScore,
      })),
  };
}

/** Every CPL division, in every region, in both leagues. */
export async function divisions(): Promise<Division[]> {
  const leagues: League[] = ["mixed", "gender"];
  const lists = await Promise.all(leagues.map(async (league) => ({ league, regions: await get<Region[]>(league, "/regions") })));
  return lists.flatMap(({ league, regions }) =>
    regions.flatMap((r) =>
      r.divisions.map((d) => ({
        id: d.divisionId,
        name: `${r.location} ${d.divisionName}`,
        location: r.location,
        // "2026 Season 4 · Gender" sorts newest-first as text, and keeps the two leagues' seasons apart.
        season: `${d.seasonYear} Season ${d.seasonNumber} · ${league === "gender" ? "Gender" : "Mixed"}`,
        league,
      })),
    ),
  );
}

/**
 * Saves past seasons' records (every player, every division in our teams' regions), so the Scouting page
 * can show where opponents played before. A past season never changes, so each division is saved once.
 * Division downloads are large (up to ~700 KB), so a sync saves a few at a time; returns how many are left.
 */
export async function syncPlayerHistory(teamDivisionIds: string[]): Promise<number> {
  const all = await divisions();
  const ours = all.filter((d) => teamDivisionIds.includes(d.id));
  const locations = new Set(ours.map((d) => d.location));
  const currentSeasons = new Set(ours.map((d) => d.season)); // still being played: not history yet
  const saved = await savedHistoryDivisions();
  const todo = all.filter((d) => locations.has(d.location) && !currentSeasons.has(d.season) && !saved.has(d.id));

  for (const division of todo.slice(0, HISTORY_PER_SYNC)) {
    const players = await get<CplPlayer[]>(division.league, `/divisions/${division.id}/players`);
    await savePlayerSeasons(
      players.map((p) => ({
        cplPlayerId: p.playerId,
        name: `${p.firstName} ${p.lastName}`.trim(),
        gender: toGender(p.gender),
        season: division.season,
        divisionId: division.id,
        division: division.name,
        team: p.teamName,
        isCaptain: p.isCaptain,
        wins: p.wins,
        losses: p.losses,
      })),
    );
  }
  return Math.max(0, todo.length - HISTORY_PER_SYNC);
}

const HISTORY_PER_SYNC = 2;

/** Names of the teams playing in a division. */
export async function divisionTeams({ id, league }: Division): Promise<string[]> {
  return (await get<{ teamName: string }[]>(league, `/divisions/${id}/teams`)).map((t) => t.teamName);
}

function toGender(value: string): Gender | null {
  return value === "Female" ? "F" : value === "Male" ? "M" : null;
}

async function get<T>(league: League, path: string): Promise<T> {
  const res = await fetch(API[league] + path, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`CPL request failed (${res.status}): ${path}`);
  return resolveReferences(await res.json()) as T;
}

/**
 * The API serializes with .NET reference preservation: objects carry "$id", repeats become
 * { "$ref": id }, and arrays are wrapped as { "$values": [...] }. This turns it back into plain JSON.
 */
export function resolveReferences(value: unknown, seen = new Map<string, unknown>()): unknown {
  if (Array.isArray(value)) return value.map((v) => resolveReferences(v, seen));
  if (!value || typeof value !== "object") return value;

  const obj = value as Record<string, unknown>;
  if (typeof obj.$ref === "string") return seen.get(obj.$ref);
  if (Array.isArray(obj.$values)) {
    const list: unknown[] = [];
    if (typeof obj.$id === "string") seen.set(obj.$id, list);
    for (const v of obj.$values) list.push(resolveReferences(v, seen));
    return list;
  }

  const out: Record<string, unknown> = {};
  if (typeof obj.$id === "string") seen.set(obj.$id, out);
  for (const [k, v] of Object.entries(obj)) if (k !== "$id") out[k] = resolveReferences(v, seen);
  return out;
}
