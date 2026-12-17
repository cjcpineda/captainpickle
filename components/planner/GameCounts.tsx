import { gameCounts, MAX_GAMES_TOGETHER, overusedPairs, type Plan } from "@/lib/planner/plan.ts";
import type { Format } from "@/lib/scouting.ts";

/** How many games each player has so far, and which rounds they sit out. */
export function GameCounts({ plan, formats }: { plan: Plan; formats: Format[][] }) {
  const counts = gameCounts(plan, formats);
  const overused = overusedPairs(plan);
  // Gender leagues have no mixed games, so the split would only repeat the total.
  const split = formats.flat().includes("mixed");

  return (
    <aside className="card game-counts">
      <div className="card-head">
        <h2>Games per player</h2>
      </div>
      {overused.length > 0 && (
        <p className="pair-warning">
          Together more than {MAX_GAMES_TOGETHER[plan.kind] === 1 ? "once" : "twice"}: {overused.join("; ")}
        </p>
      )}
      {counts.length === 0 ? (
        <p className="empty">Check who&apos;s playing to start.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Player</th>
              <th>Games</th>
              {split && <th title="Mixed / Gendered">Mx / Gn</th>}
              <th>Sits out</th>
            </tr>
          </thead>
          <tbody>
            {counts.map((p) => (
              <tr key={p.name}>
                <td>{p.name}</td>
                <td className="num">{p.games}</td>
                {split && (
                  <td className="num">
                    {p.mixed} / {p.gendered}
                  </td>
                )}
                <td className="sub">{p.sitsOut.map((r) => `R${r}`).join(", ") || "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </aside>
  );
}
