import { canPlay, FORMAT_LABEL, sittingOut, type Plan, type PlanPlayer } from "@/lib/planner/plan.ts";
import type { Format } from "@/lib/scouting.ts";

type Props = {
  round: number; // counts from 0
  formats: Format[]; // one per pair
  plan: Plan;
  playing: PlanPlayer[];
  onAssign: (game: number, spot: number, name: string) => void;
};

/** One round. Practice shows each court's two pairs against each other; match day lists our four pairs. */
export function RoundCard({ round, formats, plan, playing, onAssign }: Props) {
  const games = plan.rounds[round];
  const resting = sittingOut(plan, round);
  // When every pair is the same format, the heading says it once and leaves the names more room.
  const oneFormat = new Set(formats).size === 1;
  const tag = (game: number) => !oneFormat && <span className="tag">{FORMAT_LABEL[formats[game]]}</span>;
  const pairOf = (name: string) => games.findIndex((pair) => pair.includes(name));

  const pair = (game: number) => (
    <div className="pair">
      {games[game].map((picked, spot) => (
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
                {name !== picked && pairOf(name) >= 0 && " (already in this round)"}
              </option>
            ))}
        </select>
      ))}
    </div>
  );

  return (
    <section className="card">
      <div className={`card-head round-head ${formats[0] === "mixed" ? "mixed" : "gendered"}`}>
        <h2>Round {round + 1}</h2>
        <span className="sub">{oneFormat ? FORMAT_LABEL[formats[0]] : "Gendered"}</span>
      </div>

      {plan.kind === "practice" ? (
        <div className="round-body">
          {games.map(
            (_, game) =>
              game % 2 === 0 && (
                <div key={game} className="court">
                  <h3>
                    Court {game / 2 + 1} {tag(game)}
                  </h3>
                  {pair(game)}
                  <div className="versus">vs</div>
                  {pair(game + 1)}
                </div>
              ),
          )}
        </div>
      ) : (
        <div className="round-body">
          {games.map((_, game) => (
            <div key={game}>
              {tag(game)}
              {pair(game)}
            </div>
          ))}
        </div>
      )}

      <p className="resting">
        <b>Sitting out</b> {resting.join(", ") || "Nobody"}
      </p>
    </section>
  );
}
