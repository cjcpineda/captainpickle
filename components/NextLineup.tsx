import type { LineupGame, NextLineup as Lineup, RosterSpot } from "@/lib/lineup.ts";

const FORMAT_LABEL: Record<string, string> = { mixed: "Mixed", female: "Women's", male: "Men's" };

/** The next match's rosters and posted lineups, each in a section that expands like the results. */
export function NextLineup({ lineup, team }: { lineup: Lineup; team: string }) {
  const posted = (side: "ours" | "theirs") => lineup.games.some((g) => g[side]);

  return (
    <section className="card">
      <div className="card-head">
        <h2>Next match lineup</h2>
        <span className="sub">
          Ours {posted("ours") ? "posted" : "not posted"} · {lineup.opponent} {posted("theirs") ? "posted" : "not posted"}
        </span>
      </div>
      <ul className="rows">
        <li>
          <details className="result-row">
            <summary className="row lineup-summary">
              <b>Rosters</b>
              <span className="sub">
                {lineup.ours.length} vs {lineup.theirs.length} players<span className="tap-hint"> · tap to see</span>
              </span>
            </summary>
            <div className="games rosters">
              <Roster title={team} players={lineup.ours} />
              <Roster title={lineup.opponent} players={lineup.theirs} />
            </div>
          </details>
        </li>
        <li>
          <details className="result-row">
            <summary className="row lineup-summary">
              <b>Lineup</b>
              <span className="sub">
                {posted("ours") || posted("theirs") ? "8 rounds" : "Not posted yet"}
                <span className="tap-hint"> · tap to see</span>
              </span>
            </summary>
            <ol className="rows games">
              {lineup.games.map((g, i) => (
                <GameRow key={i} game={g} first={i === 0 || lineup.games[i - 1].round !== g.round} />
              ))}
            </ol>
          </details>
        </li>
      </ul>
    </section>
  );
}

function Roster({ title, players }: { title: string; players: RosterSpot[] }) {
  return (
    <div>
      <h3>{title}</h3>
      <ol className="roster-list">
        {players.map((p) => (
          <li key={p.name}>
            <span className="sub">{p.ranking ?? "–"}</span> {p.name}
            {p.isCaptain && <span className="tag"> C</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function GameRow({ game, first }: { game: LineupGame; first: boolean }) {
  const pair = (p: [string, string] | null) => (p ? p.join(" & ") : <span className="sub">TBD</span>);
  return (
    <li className="row">
      <span className="sub">
        {first && `Round ${game.round}`}
        {first && <br />}
        <span className="tag">{FORMAT_LABEL[game.format] ?? game.format}</span>
      </span>
      <span>
        <b>{pair(game.ours)}</b> <span className="sub">vs</span> {pair(game.theirs)}
      </span>
      <span />
    </li>
  );
}
