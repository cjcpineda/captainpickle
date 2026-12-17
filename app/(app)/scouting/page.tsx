import Link from "next/link";
import { requireCaptain } from "@/lib/auth.ts";
import { leagueToday } from "@/lib/deadline.ts";
import { longDate, monthDay } from "@/lib/dates.ts";
import { getTeam, results, upcomingFixtures, type Result } from "@/lib/repo.ts";
import { divisionPlayerRecords, type DivisionPlayerRecord } from "@/lib/cpl.ts";
import { playerHistory, type PlayerSeason } from "@/lib/history.ts";
import { PlayerHistory } from "@/components/scouting/PlayerHistory.tsx";
import { scoutingReport, type Format, type ScoutingReport, type ScoutedPair, type ScoutedPlayer } from "@/lib/scouting.ts";

const FORMAT_LABEL: Record<Format, string> = { mixed: "Mixed", womens: "Women's", mens: "Men's" };

export default async function ScoutingPage({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  const [captain, { team }] = await Promise.all([requireCaptain(), searchParams]);
  const fixtures = await upcomingFixtures(captain.teamId, leagueToday());
  const fixture = team ? fixtures.find((f) => f.opponentId === Number(team)) : fixtures[0];
  // Any team in the captain's own division can be scouted; teams in other divisions can't.
  const asked = !fixture && team ? await getTeam(Number(team)) : undefined;
  const opponentId = fixture?.opponentId ?? (asked?.divisionId === captain.divisionId ? asked.id : null);

  if (!opponentId) {
    return <p className="empty card">No upcoming opponent to scout.</p>;
  }

  const [report, played, division] = await Promise.all([
    scoutingReport(opponentId),
    results(opponentId),
    divisionPlayerRecords(captain.divisionId),
  ]);
  // The opponent's roster this season (from CPL), and where each player has played before.
  const roster = division.filter((p) => p.team.toLowerCase() === report.team.toLowerCase());
  const history = await playerHistory(roster.map((p) => p.id).filter(Boolean), captain.divisionId);
  const ask = `Give me recommended counter-pairings for all eight rounds against ${report.team}, based on their likely pairs and strongest players.`;

  return (
    <>
      <div className="page-head">
        <div>
          <div className="kicker">Scouting report{fixture && ` · ${longDate(fixture.playOn)}`}</div>
          <h1>{report.team}</h1>
          <div className="sub">
            {report.gamesOnFile} game{report.gamesOnFile === 1 ? "" : "s"} on file · {report.roster.length} players
          </div>
        </div>
        <Link className="button" href={`/strategist?q=${encodeURIComponent(ask)}`}>
          Get counter-pairings
        </Link>
      </div>

      {report.gamesOnFile === 0 && (
        <p className="notice">
          No {report.team} games this season yet. Strongest players are ranked by their past CPL seasons until they play.
        </p>
      )}
      <Report report={withPastSeasons(report, roster, history)} played={played} />

      <PlayerHistory roster={roster} history={history} />
    </>
  );
}

function Report({ report, played }: { report: ScoutingReport; played: Result[] }) {
  return (
    <div className="scouting">
      <div className="stack">
        <section className="card">
          <div className="card-head">
            <h2>Strongest players</h2>
            <span className="sub">{report.gamesOnFile === 0 ? "By past seasons' win rate" : "By win rate"}</span>
          </div>
          {report.strongest.length === 0 ? (
            <p className="empty">Not enough games yet.</p>
          ) : (
            <ol className="rows">
              {report.strongest.map((p, i) => (
                <li key={p.name} className="row stat-row">
                  <span className="rank">{i + 1}</span>
                  <PlayerName player={p} />
                  <Record wins={p.wins} games={p.games} pointDiff={p.pointDiff} />
                </li>
              ))}
            </ol>
          )}
        </section>

        <TeamRecord played={played} />
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Likely pairs</h2>
          <span className="sub">Most frequent first</span>
        </div>
        {report.likelyPairs.length === 0 ? (
          <p className="empty">No pairings on file.</p>
        ) : (
          <ul className="rows">
            {report.likelyPairs.slice(0, 10).map((pair) => (
              <PairRow key={pair.players.join()} pair={pair} />
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Roster</h2>
        </div>
        {report.roster.length === 0 ? (
          <p className="empty">No players on file.</p>
        ) : (
          <ul className="rows">
            {report.roster.map((p) => (
              <li key={p.name} className="row stat-row">
                <span className="rank">{p.gender ?? "–"}</span>
                <span>{p.name}</span>
                <Record wins={p.wins} games={p.games} pointDiff={p.pointDiff} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * At the start of a season an opponent has no games on file. Fill the roster from CPL's list and rank
 * the strongest players by their past seasons' records, so the page keeps its shape.
 */
function withPastSeasons(report: ScoutingReport, roster: DivisionPlayerRecord[], history: PlayerSeason[]): ScoutingReport {
  if (report.gamesOnFile > 0) return report;

  const past = roster.map((p): ScoutedPlayer => {
    const seasons = history.filter((s) => s.cplPlayerId === p.id);
    const wins = seasons.reduce((n, s) => n + s.wins, 0);
    const games = wins + seasons.reduce((n, s) => n + s.losses, 0);
    return { name: p.name, gender: p.gender, games, wins, pointDiff: 0 };
  });
  const strongest = past
    .filter((p) => p.games >= MIN_PAST_GAMES)
    .sort((a, b) => b.wins / b.games - a.wins / a.games || b.games - a.games)
    .slice(0, 4);

  return { ...report, roster: report.roster.length > 0 ? report.roster : past, strongest };
}

const MIN_PAST_GAMES = 4; // fewer past games than this says too little to rank on

function TeamRecord({ played }: { played: Result[] }) {
  const won = played.filter((r) => r.gamesWon > r.gamesLost).length;
  const lost = played.filter((r) => r.gamesWon < r.gamesLost).length;
  const tied = played.length - won - lost;
  return (
    <section className="card">
      <div className="card-head">
        <h2>Record</h2>
        <span className="sub">
          {won}–{lost}
          {tied > 0 && `–${tied}`} in league matches
        </span>
      </div>
      {played.length === 0 ? (
        <p className="empty">No league results yet.</p>
      ) : (
        <ul className="rows">
          {played.map((r) => {
            const outcome = r.gamesWon > r.gamesLost ? "w" : r.gamesWon < r.gamesLost ? "l" : "t";
            return (
              <li key={r.matchId} className="row record-row">
                <span>
                  {r.isHome ? "vs" : "@"} {r.opponent} <span className="sub">{monthDay(r.playedOn)}</span>
                </span>
                <span className="record">
                  <span className={`badge ${outcome}`}>{outcome.toUpperCase()}</span>
                  {r.gamesWon}–{r.gamesLost}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PlayerName({ player }: { player: ScoutedPlayer }) {
  return (
    <span>
      <b>{player.name}</b> {player.gender && <span className="sub">{player.gender}</span>}
    </span>
  );
}

function PairRow({ pair }: { pair: ScoutedPair }) {
  return (
    <li className="row stat-row">
      <span className="tag">{pair.format ? FORMAT_LABEL[pair.format] : "?"}</span>
      <b>{pair.players.join(" & ")}</b>
      <Record wins={pair.wins} games={pair.games} pointDiff={pair.pointDiff} />
    </li>
  );
}

function Record({ wins, games, pointDiff }: { wins: number; games: number; pointDiff: number }) {
  if (games === 0) return <span className="sub">No games</span>;
  return (
    <span className="record">
      {wins}–{games - wins}
      {pointDiff !== 0 && <span className="sub">{pointDiff > 0 ? `+${pointDiff}` : pointDiff} pts</span>}
    </span>
  );
}
