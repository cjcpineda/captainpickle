/** Saved plans (one per team per night) and the roster captains pick from. */
import { z } from "zod";
import { cplPlayerRecords } from "../cpl.ts";
import { getMeta, setMeta } from "../db.ts";
import { teamPlayers } from "../repo.ts";
import { canPlay, emptyPlan, GAMES_PER_ROUND, matchFormats, ROUNDS, type Plan, type PlanPlayer } from "./plan.ts";

const Name = z.string().max(100);

export const PlanDate = z.iso.date();

export const PlanInput = z.object({
  playing: z.array(Name.min(1)).max(100),
  rounds: z.array(z.array(z.tuple([Name, Name])).length(GAMES_PER_ROUND)).length(ROUNDS),
});

const key = (teamId: number, date: string) => `lineup_plan:${teamId}:${date}`;

export async function loadPlan(teamId: number, date: string): Promise<Plan> {
  const saved = await getMeta(key(teamId, date));
  return saved ? (JSON.parse(saved) as Plan) : emptyPlan();
}

export async function savePlan(teamId: number, date: string, plan: Plan) {
  await setMeta(key(teamId, date), JSON.stringify(plan));
}

/** The CPL roster, plus anyone from practice uploads or this plan, who can play in this division. */
export async function planRoster(teamId: number, division: string | null, plan: Plan): Promise<PlanPlayer[]> {
  const [records, onFile] = await Promise.all([cplPlayerRecords(teamId), teamPlayers(teamId)]);
  const planned = plan.playing.map((name) => ({ name, gender: null }));

  // First one wins, so CPL's spelling and gender are kept over the others.
  const players = new Map<string, PlanPlayer>();
  for (const { name, gender } of [...records, ...onFile, ...planned]) {
    const id = name.toLowerCase();
    if (!players.has(id)) players.set(id, { name, gender });
  }

  const formats = matchFormats(division).flat();
  return [...players.values()]
    .filter((p) => formats.some((format) => canPlay(p, format, 0) || canPlay(p, format, 1)))
    .sort((a, b) => a.name.localeCompare(b.name));
}
