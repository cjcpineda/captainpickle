import { canPlay, FORMAT_LABEL, sittingOut, type Plan, type PlanPlayer } from "@/lib/planner/plan.ts";
import type { Format } from "@/lib/scouting.ts";

type Props = {
  round: number; // counts from 0
  formats: Format[]; // one per game
  plan: Plan;
  playing: PlanPlayer[];
  onAssign: (game: number, spot: number, name: string) => void;
};

/** One round: a dropdown for each spot, and who's sitting out. */
export function RoundCard({ round, formats, plan, playing, onAssign }: Props) {
  const games = plan.rounds[round];
  const resting = sittingOut(plan, round);
  // When every game is the same format, the heading says it once and leaves the names more room.
  const oneFormat = new Set(formats).size === 1;
  // Practice shows which pairs face each other: "Court 1" vs the pair below it.
  const tag = (game: number) => {
    if (plan.kind === "practice") return game % 2 === 0 ? `Court ${game / 2 + 1}` : "vs";
    return oneFormat ? null : FORMAT_LABEL[formats[game]];
  };
  const gameOf = (name: string) => games.findIndex((pair) => pair.includes(name));

  return (
    <section className="card">
      <div className={`card-head round-head ${formats[0] === "mixed" ? "mixed" : "gendered"}`}>
        <h2>Round {round + 1}</h2>
        <span className="sub">{oneFormat ? FORMAT_LABEL[formats[0]] : "Gendered"}</span>
      </div>
      <ol className={`round-games ${tag(0) ? "with-tags" : ""} ${plan.kind}`}>
        {games.map((pair, game) => (
          <li key={game}>
            {tag(game) && <span className="tag">{tag(game)}</span>}
            {pair.map((picked, spot) => (
              <select
                key={spot}
                value={picked}
                onChange={(e) => onAssign(game, spot, e.target.value)}
                aria-label={`Round ${round + 1}, pair ${game + 1}, player ${spot + 1}`}
              >
                <option value="">Pick player</option>
                {playing
                  .filter((p) => canPlay(p, formats[game], spot))
                  .map(({ name }) => (
                    <option key={name} value={name}>
                      {name}
                      {/* Picking someone already in this round moves them here. */}
                      {name !== picked && gameOf(name) >= 0 && ` (in pair ${gameOf(name) + 1})`}
                    </option>
                  ))}
              </select>
            ))}
          </li>
        ))}
      </ol>
      <p className="resting">
        <b>Sitting out</b> {resting.join(", ") || "Nobody"}
      </p>
    </section>
  );
}
