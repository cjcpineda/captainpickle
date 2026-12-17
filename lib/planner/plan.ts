/** A night's lineup plan: who's playing, and who pairs up in each round. No database here, so the browser can use it too. */
import type { Gender } from "../rules.ts";
import type { Format } from "../scouting.ts";

export const ROUNDS = 8;
export const GAMES_PER_ROUND = 4;

/** Practice: our pairs play each other (1 v 2, 3 v 4). Match day: each pair plays an opponent. */
export type PlanKind = "practice" | "match";

/** How often a pair can play together before we point it out. Practice is for trying new partners. */
export const MAX_GAMES_TOGETHER: Record<PlanKind, number> = { practice: 1, match: 2 };

export const FORMAT_LABEL: Record<Format, string> = { mixed: "Mixed", womens: "Women's", mens: "Men's" };

export type PlanPlayer = { name: string; gender: Gender | null };

/** Two player names; "" is a spot that isn't filled yet. */
export type Pair = [string, string];

export type Plan = { kind: PlanKind; playing: string[]; rounds: Pair[][] };

export type PlayerCount = {
  name: string;
  games: number;
  mixed: number;
  gendered: number;
  sitsOut: number[]; // round numbers, counting only rounds that are fully planned
};

export const emptyPlan = (kind: PlanKind = "practice"): Plan => ({
  kind,
  playing: [],
  rounds: Array.from({ length: ROUNDS }, () => Array.from({ length: GAMES_PER_ROUND }, (): Pair => ["", ""])),
});

/** The format of every game, by round. Mixed leagues alternate mixed and gendered rounds; gender leagues are all one gender. */
export function matchFormats(division: string | null): Format[][] {
  const only: Format | null = /women/i.test(division ?? "") ? "womens" : /\bmen/i.test(division ?? "") ? "mens" : null;
  return Array.from({ length: ROUNDS }, (_, round): Format[] => {
    if (only) return Array(GAMES_PER_ROUND).fill(only);
    return round % 2 === 0 ? ["mixed", "mixed", "mixed", "mixed"] : ["womens", "womens", "mens", "mens"];
  });
}

/** Whether a player can fill a spot. In mixed, the man is listed first. Unknown genders fit anywhere. */
export function canPlay(player: PlanPlayer, format: Format, spot: number): boolean {
  const needed: Gender = format === "mixed" ? (spot === 0 ? "M" : "F") : format === "mens" ? "M" : "F";
  return player.gender === null || player.gender === needed;
}

/** Puts a player in a spot. If they were already in that round, they move, since nobody plays twice in a round. */
export function assign(plan: Plan, round: number, game: number, spot: number, name: string): Plan {
  const rounds = plan.rounds.map((games, r) =>
    r !== round
      ? games
      : games.map((pair, g) => pair.map((current, s) => (g === game && s === spot ? name : current === name ? "" : current)) as Pair),
  );
  return { ...plan, rounds };
}

/** Marks a player in or out for the night. Marking them out also clears them from every round. */
export function setPlaying(plan: Plan, name: string, playing: boolean): Plan {
  if (playing) return { ...plan, playing: [...plan.playing.filter((n) => n !== name), name] };
  return {
    ...plan,
    playing: plan.playing.filter((n) => n !== name),
    rounds: plan.rounds.map((games) => games.map((pair) => pair.map((n) => (n === name ? "" : n)) as Pair)),
  };
}

/** Who's playing tonight but not in this round. */
export function sittingOut(plan: Plan, round: number): string[] {
  const inRound = new Set(plan.rounds[round].flat());
  return plan.playing.filter((name) => !inRound.has(name)).sort();
}

/** Games planned so far for everyone playing, most games first. */
export function gameCounts(plan: Plan, formats: Format[][]): PlayerCount[] {
  const isFull = (games: Pair[]) => games.flat().every(Boolean);
  return plan.playing
    .map((name) => {
      const played = plan.rounds.flatMap((games, r) => games.flatMap((pair, g) => (pair.includes(name) ? [formats[r][g]] : [])));
      const mixed = played.filter((f) => f === "mixed").length;
      const sitsOut = plan.rounds.flatMap((games, r) => (isFull(games) && !games.flat().includes(name) ? [r + 1] : []));
      return { name, games: played.length, mixed, gendered: played.length - mixed, sitsOut };
    })
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

/** How many games each pair plays together, keyed by "A & B". */
export function pairCounts(plan: Plan): Map<string, number> {
  const counts = new Map<string, number>();
  for (const pair of plan.rounds.flat()) {
    const key = [...pair].sort().join(" & ");
    if (pair.every(Boolean)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Pairs planned together more often than this kind of night allows. */
export function overusedPairs(plan: Plan): string[] {
  return [...pairCounts(plan)].filter(([, games]) => games > MAX_GAMES_TOGETHER[plan.kind]).map(([pair]) => pair);
}
