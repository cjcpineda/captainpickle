import { requireCaptain } from "@/lib/auth.ts";
import { monthDay, weekday } from "@/lib/dates.ts";
import { leagueOpponents, playerGames, practiceSessions, teamPlayers } from "@/lib/repo.ts";
import { cplPlayerRecords, divisionPlayerRecords, opponentStrength } from "@/lib/cpl.ts";
import { pairRecords } from "@/lib/scouting.ts";
import { sessionsWithFiles } from "@/lib/uploads.ts";
import { PracticeUpload } from "@/components/practice/PracticeUpload.tsx";
import { PlayerRow, type PlayerSummary } from "@/components/practice/PlayerRow.tsx";
import { deletePractice } from "./actions.ts";

export default async function PracticePage() {
  const captain = await requireCaptain();
  const [sessions, players] = await Promise.all([practiceSessions(captain.teamId), playerSummaries(captain)]);
  const withFile = await sessionsWithFiles(sessions.map((s) => s.matchId));

  return (
    <>
      <div className="page-head">
        <div>
          <div className="kicker">Practice data</div>
          <h1>Practice</h1>
          <div className="sub">Upload practice games so the AI Strategist can weigh them alongside league results.</div>
        </div>
      </div>

      <div className="grid">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>Upload</h2>
            </div>
            <div className="card-body">
              <PracticeUpload />
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Players</h2>
              <span className="sub">Best CPL win % first · tap a player for partners and games</span>
            </div>
            {players.length === 0 ? (
              <p className="empty">No players yet. Sync from CPL on the Schedule page, or upload a practice.</p>
            ) : (
              <ol className="rows">
                {players.map((p, i) => (
                  <PlayerRow key={p.name} player={p} rank={i + 1} />
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="card">
          <div className="card-head">
            <h2>Sessions</h2>
          </div>
          {sessions.length === 0 ? (
            <p className="empty">No practice uploaded yet.</p>
          ) : (
            <ul className="rows">
              {sessions.map((s) => (
                <li key={s.matchId} className="row session-row">
                  <div className="date-chip">
                    <span>{weekday(s.playedOn)}</span>
                    <b>{monthDay(s.playedOn)}</b>
                  </div>
                  <div>
                    <div className="opponent">{s.games} games</div>
                    <div className="sub">
                      {withFile.has(s.matchId) ? (
                        <a href={`/practice/file/${s.matchId}`} target="_blank" rel="noreferrer">
                          {s.source.replace(/^Practice upload: /, "")}
                        </a>
                      ) : (
                        s.source.replace(/^Practice upload: /, "")
                      )}
                    </div>
                  </div>
                  <form action={deletePractice.bind(null, s.matchId)}>
                    <button className="icon-button" aria-label={`Delete practice from ${monthDay(s.playedOn)}`}>
                      ×
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}

/**
 * Every player on the team: the CPL roster plus anyone who only shows up in uploaded games,
 * each with their league record, partners and game log. Best CPL win % first.
 */
async function playerSummaries(captain: { teamId: number; divisionId: string }): Promise<PlayerSummary[]> {
  const [onFile, records, pairs, faced, division] = await Promise.all([
    teamPlayers(captain.teamId),
    cplPlayerRecords(captain.teamId),
    pairRecords(captain.teamId),
    leagueOpponents(captain.teamId),
    divisionPlayerRecords(captain.divisionId),
  ]);
  const strength = opponentStrength(faced, division);
  const key = (name: string) => name.toLowerCase();
  const recordOf = new Map(records.map((r) => [key(r.name), r]));
  const idOf = new Map(onFile.map((p) => [key(p.name), p]));
  const names = new Map([...records, ...onFile].map((p) => [key(p.name), p.name]));

  const summaries = await Promise.all(
    [...names.values()].map(async (name) => {
      const record = recordOf.get(key(name));
      const player = idOf.get(key(name));
      return {
        name,
        gender: record?.gender ?? player?.gender ?? null,
        wins: record?.wins ?? 0,
        losses: record?.losses ?? 0,
        oppStrength: strength.get(key(name)),
        pairs: pairs.filter((p) => p.players.some((n) => key(n) === key(name))),
        games: player ? (await playerGames(player.id)).reverse() : [],
      };
    }),
  );

  // Someone with no games and no CPL record is a leftover from a deleted upload: leave them off.
  const listed = summaries.filter((p) => recordOf.has(key(p.name)) || p.games.length > 0);

  const rate = (p: PlayerSummary) => (p.wins + p.losses === 0 ? -1 : p.wins / (p.wins + p.losses));
  return listed.sort((a, b) => rate(b) - rate(a) || b.wins - a.wins || a.name.localeCompare(b.name));
}
