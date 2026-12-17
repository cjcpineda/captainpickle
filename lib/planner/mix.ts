/** Fills in a practice's empty spots with fresh partners, so captains can test out chemistry. */
import type { Format } from "../scouting.ts";
import { assign, canPlay, gameCounts, pairCounts, type Plan, type PlanPlayer } from "./plan.ts";

const TRIES = 150;

/** Tries many random mixes and keeps the best. Spots the captain already picked never change. */
export function mixPairs(plan: Plan, playing: PlanPlayer[], formats: Format[][]): Plan {
  const mixes = Array.from({ length: TRIES }, () => randomMix(plan, playing, formats));
  return mixes.reduce((best, mix) => (cost(mix, formats) < cost(best, formats) ? mix : best));
}

function randomMix(plan: Plan, playing: PlanPlayer[], formats: Format[][]): Plan {
  let mix = plan;
  formats.forEach((games, round) => {
    for (let firstPair = 0; firstPair < games.length; firstPair += 2) {
      const filled = fillCourt(mix, round, firstPair, playing, games);
      if (filled) mix = filled;
    }
  });
  return mix;
}

/** Fills one court's two pairs, or returns null if there aren't enough players left for it. */
function fillCourt(plan: Plan, round: number, firstPair: number, playing: PlanPlayer[], games: Format[]): Plan | null {
  let next = plan;
  for (const game of [firstPair, firstPair + 1]) {
    for (const spot of [0, 1]) {
      const pair = next.rounds[round][game];
      if (pair[spot]) continue;
      const taken = next.rounds[round].flat();
      const free = playing.filter((p) => !taken.includes(p.name) && canPlay(p, games[game], spot));
      if (free.length === 0) return null;
      next = assign(next, round, game, spot, bestPick(next, free, pair[1 - spot]));
    }
  }
  return next;
}

/** Whoever has played least and partnered this player least, with ties broken at random. */
function bestPick(plan: Plan, free: PlanPlayer[], partner: string): string {
  const score = ({ name }: PlanPlayer) => {
    const pairs = plan.rounds.flat().filter((pair) => pair.includes(name));
    const together = partner ? pairs.filter((pair) => pair.includes(partner)).length : 0;
    return pairs.length + 2 * together + Math.random();
  };
  return free.map((p) => ({ name: p.name, score: score(p) })).sort((a, b) => a.score - b.score)[0].name;
}

/** Lower is better: uneven game counts cost the most, then partners who repeat. */
function cost(plan: Plan, formats: Format[][]): number {
  const games = gameCounts(plan, formats).map((p) => p.games);
  const repeats = [...pairCounts(plan).values()].reduce((sum, times) => sum + (times - 1) ** 2, 0);
  return 10 * (Math.max(0, ...games) - Math.min(...games, Infinity)) + repeats;
}
