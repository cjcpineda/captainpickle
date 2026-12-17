import Form from "next/form";
import Link from "next/link";
import { requireCaptain } from "@/lib/auth.ts";
import { longDate, monthDay } from "@/lib/dates.ts";
import { leagueToday } from "@/lib/deadline.ts";
import { matchFormats } from "@/lib/planner/plan.ts";
import { loadPlan, PlanDate, planRoster } from "@/lib/planner/store.ts";
import { upcomingFixtures } from "@/lib/repo.ts";
import { Planner } from "@/components/planner/Planner.tsx";

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const [captain, { date }] = await Promise.all([requireCaptain(), searchParams]);
  const fixtures = await upcomingFixtures(captain.teamId, leagueToday());

  // The night asked for, else the next match, else today.
  const asked = PlanDate.safeParse(date);
  const night = asked.success ? asked.data : (fixtures[0]?.playOn ?? leagueToday());
  const fixture = fixtures.find((f) => f.playOn === night);
  const title = fixture ? `${fixture.isHome ? "vs" : "@"} ${fixture.opponent}` : "Practice night";

  const plan = await loadPlan(captain.teamId, night);
  const roster = await planRoster(captain.teamId, captain.division, plan);

  return (
    <>
      <div className="page-head planner-head">
        <div>
          <div className="kicker">Lineup planner · {longDate(night)}</div>
          <h1>{title}</h1>
        </div>
        <Form action="/planner" className="night-form">
          <input key={night} type="date" name="date" defaultValue={night} aria-label="Night to plan" required />
          <button className="button secondary small">Open</button>
        </Form>
      </div>

      {fixtures.length > 0 && (
        <nav className="nights" aria-label="Upcoming matches">
          {fixtures.map((f) => (
            <Link key={f.id} href={`/planner?date=${f.playOn}`} aria-current={f.playOn === night ? "page" : undefined}>
              {monthDay(f.playOn)} {f.isHome ? "vs" : "@"} {f.opponent}
            </Link>
          ))}
        </nav>
      )}

      {/* The key starts the planner fresh when the captain switches nights. */}
      <Planner
        key={night}
        night={night}
        heading={{ team: captain.teamName, match: title, date: longDate(night) }}
        roster={roster}
        formats={matchFormats(captain.division)}
        saved={plan}
      />
    </>
  );
}
