import type { DivisionPlayerRecord } from "@/lib/cpl.ts";
import type { PlayerSeason } from "@/lib/history.ts";

/** An opponent's roster, each player with the divisions and teams they played for in past CPL seasons. */
export function PlayerHistory({ roster, history }: { roster: DivisionPlayerRecord[]; history: PlayerSeason[] }) {
  const seasonsOf = Map.groupBy(history, (s) => s.cplPlayerId);

  return (
    <section className="card history">
      <div className="card-head">
        <h2>Player history</h2>
        <span className="sub">Past CPL seasons</span>
      </div>
      {roster.length === 0 ? (
        <p className="empty">No roster on file yet. It fills in after the next CPL sync.</p>
      ) : (
        <ul className="rows">
          {roster.map((p) => {
            const seasons = seasonsOf.get(p.id) ?? [];
            return (
              <li key={p.id ?? p.name} className="row history-row">
                <span>
                  <b>{p.name}</b> {p.gender && <span className="sub">{p.gender}</span>}
                </span>
                {seasons.length === 0 ? (
                  <span className="sub">No past seasons on file</span>
                ) : (
                  <ul className="history-seasons">
                    {seasons.map((s) => (
                      <li key={`${s.divisionId}|${s.team}`}>
                        <span className="sub">{s.season}</span> {s.division} · {s.team}
                        {s.isCaptain && <span className="tag">Captain</span>}
                        <span className="record">
                          {s.wins}–{s.losses}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
