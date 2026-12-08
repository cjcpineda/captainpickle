import { monthDay } from "@/lib/dates.ts";
import type { PlayerGame } from "@/lib/repo.ts";
import type { PairRecord, WinLoss } from "@/lib/scouting.ts";
import type { Gender } from "@/lib/rules.ts";

const FORMAT_LABEL = { mixed: "Mixed", womens: "Women's", mens: "Men's" } as const;

/** Everything we know about one of our players, for the Practice page. */
export type PlayerSummary = {
  name: string;
  gender: Gender | null;
  wins: number; // CPL league record this season
  losses: number;
  oppStrength?: number; // average win rate of league opponents faced, 0–1
  pairs: PairRecord[]; // every pair they've played in, league + practice
  games: PlayerGame[]; // every game on file, newest first
};

/** One player: a summary row that expands, like the dashboard's results, into their partners and games. */
export function PlayerRow({ player, rank }: { player: PlayerSummary; rank: number }) {
  return (
    <li>
      <details className="result-row">
        <summary className="row player-row">
          <span className="rank">{rank}</span>
          <div>
            <div className="opponent">
              {player.name} {player.gender && <span className="sub">{player.gender}</span>}
            </div>
            <div className="sub">
              {player.pairs.length} partners · {player.games.length} games
              <span className="tap-hint"> · tap for details</span>
            </div>
          </div>
          <div className="player-stats">
            <Stat label="CPL" value={player.wins + player.losses === 0 ? "–" : `${player.wins}–${player.losses}`} />
            <Stat label="Win %" value={pct(rate(player.wins, player.losses))} />
            <Stat label="Opp. %" value={pct(player.oppStrength)} title="Average win % of the league opponents they faced" />
          </div>
        </summary>

        <div className="games player-detail">
          <h3>Partners</h3>
          {player.pairs.length === 0 ? (
            <p className="empty">No games with a partner yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Partner</th>
                  <th>League</th>
                  <th>Practice</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {player.pairs.map((p) => (
                  <tr key={p.players.join()}>
                    <td>
                      <span className="tag">{p.format ? FORMAT_LABEL[p.format] : "?"}</span>{" "}
                      <b>{p.players.find((n) => n !== player.name) ?? p.players[1]}</b>
                    </td>
                    <td>{record(p.league)}</td>
                    <td>{record(p.practice)}</td>
                    <td className="num">{record(total(p))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h3>Games</h3>
          {player.games.length === 0 ? (
            <p className="empty">No games on file yet.</p>
          ) : (
            <ol className="rows">
              {player.games.map((g, i) => (
                <li key={i} className="row game-row">
                  <span className="sub">
                    {monthDay(g.playedOn)}
                    <br />
                    <span className="tag">{g.kind === "league" ? "League" : "Practice"}</span>
                  </span>
                  <span>
                    with <b>{g.partner}</b> <span className="sub">vs</span> {g.opponents.join(" & ")}
                  </span>
                  <span className={`result game-score ${g.won ? "won" : "lost"}`}>{g.score}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </details>
    </li>
  );
}

function Stat({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <span className="stat" title={title}>
      <b>{value}</b>
      <small>{label}</small>
    </span>
  );
}

function total(p: PairRecord): WinLoss {
  return {
    games: p.league.games + p.practice.games,
    wins: p.league.wins + p.practice.wins,
    pointDiff: p.league.pointDiff + p.practice.pointDiff,
  };
}

const rate = (wins: number, losses: number) => (wins + losses === 0 ? undefined : wins / (wins + losses));

/** A 0–1 rate as a whole percent, or a dash when there is nothing to show. */
const pct = (r: number | undefined) => (r === undefined ? "–" : `${Math.round(100 * r)}%`);

const record = ({ games, wins }: WinLoss) => (games === 0 ? "–" : `${wins}–${games - wins}`);
