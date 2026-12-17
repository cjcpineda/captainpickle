/** Saved plans (one per team per night) and the roster captains pick from. */
import { z } from "zod";
import { cplPlayerRecords } from "../cpl.ts";
import { getMeta, setMeta } from "../db.ts";
import { teamPlayers } from "../repo.ts";
import { canPlay, emptyPlan, matchFormats, ROUNDS, type Plan, type PlanKind, type PlanPlayer } from "./plan.ts";

const Name = z.string().max(100);

export const PlanDate = z.iso.date();

export const PlanInput = z.object({
  kind: z.enum(["practice", "match"]),
  playing: z.array(Name.min(1)).max(100),
  rounds: z.array(z.array(z.tuple([Name, Name])).min(4).max(6)).length(ROUNDS),
});

/** Practice and match day are separate plans, even on the same date. */
const key = (teamId: number, date: string, kind: PlanKind) =>
  `lineup_plan:${teamId}:${date}${kind === "practice" ? ":practice" : ""}`;

/** The saved plan, or an empty one of the given kind. */
export async function loadPlan(teamId: number, date: string, kind: PlanKind): Promise<Plan> {
  const saved = await getMeta(key(teamId, date, kind));
  return { ...emptyPlan(), ...(saved && (JSON.parse(saved) as Plan)), kind };
}

export async function savePlan(teamId: number, date: string, plan: Plan) {
  await setMeta(key(teamId, date, plan.kind), JSON.stringify(plan));
}

/**
 * The team's CPL roster. Practice uploads can include guests, so their names are only used before the first CPL sync.
 * Anyone already in this plan stays listed, even if they have since left the roster.
 */
export async function planRoster(teamId: number, division: string | null, plan: Plan): Promise<PlanPlayer[]> {
  const [records, onFile] = await Promise.all([cplPlayerRecords(teamId), teamPlayers(teamId)]);
  const planned = plan.playing.map((name) => ({ name, gender: null }));

  // First one wins, so the roster's spelling and gender are kept.
  const players = new Map<string, PlanPlayer>();
  for (const { name, gender } of [...(records.length > 0 ? records : onFile), ...planned]) {
    const id = name.toLowerCase();
    if (!players.has(id)) players.set(id, { name, gender });
  }

  const formats = matchFormats(division).flat();
  return [...players.values()]
    .filter((p) => formats.some((format) => canPlay(p, format, 0) || canPlay(p, format, 1)))
    .sort((a, b) => a.name.localeCompare(b.name));
}
