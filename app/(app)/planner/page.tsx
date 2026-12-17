import Form from "next/form";
import Link from "next/link";
import { requireCaptain } from "@/lib/auth.ts";
import { longDate } from "@/lib/dates.ts";
import { leagueToday } from "@/lib/deadline.ts";
import type { PlanKind } from "@/lib/planner/plan.ts";
import { loadPlan, PlanDate, planRoster } from "@/lib/planner/store.ts";
import { upcomingFixtures } from "@/lib/repo.ts";
import { Planner } from "@/components/planner/Planner.tsx";

const KINDS: Record<PlanKind, string> = { practice: "Practice", match: "Match day" };

/** Plans one date: today, unless the captain picks another. */
export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ date?: string; kind?: string }> }) {
  const [captain, { date, kind: wanted }] = await Promise.all([requireCaptain(), searchParams]);
  const asked = PlanDate.safeParse(date);
  const night = asked.success ? asked.data : leagueToday();

  // Starts on Match day when CPL has a match that date. The captain can switch.
  const isMatch = (await upcomingFixtures(captain.teamId, night)).some((f) => f.playOn === night);
  const kind: PlanKind = wanted === "practice" || wanted === "match" ? wanted : isMatch ? "match" : "practice";
  const plan = await loadPlan(captain.teamId, night, kind);
  const roster = await planRoster(captain.teamId, captain.division, plan);

  return (
    <>
      <div className="page-head planner-head">
        <div>
          <div className="kicker">Planner</div>
          <h1>{longDate(night)}</h1>
        </div>
        <Form action="/planner" className="night-form">
          <input key={night} type="date" name="date" defaultValue={night} aria-label="Date to plan" required />
          <button className="button secondary small">Open</button>
        </Form>
      </div>

      <nav className="kind-switch" aria-label="Kind of night">
        {Object.entries(KINDS).map(([value, label]) => (
          <Link key={value} href={`/planner?date=${night}&kind=${value}`} aria-current={value === kind ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>

      {/* The key starts the planner fresh when the captain switches dates or kinds. */}
      <Planner
        key={`${night} ${kind}`}
        night={night}
        heading={{ team: captain.teamName, date: `${longDate(night)}, ${night.slice(0, 4)}` }}
        roster={roster}
        division={captain.division}
        saved={plan}
      />
    </>
  );
}
