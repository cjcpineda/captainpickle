import Form from "next/form";
import { requireCaptain } from "@/lib/auth.ts";
import { longDate } from "@/lib/dates.ts";
import { leagueToday } from "@/lib/deadline.ts";
import { matchFormats } from "@/lib/planner/plan.ts";
import { loadPlan, PlanDate, planRoster } from "@/lib/planner/store.ts";
import { Planner } from "@/components/planner/Planner.tsx";

/** Plans a practice: today's, unless the captain picks another date. */
export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const [captain, { date }] = await Promise.all([requireCaptain(), searchParams]);
  const asked = PlanDate.safeParse(date);
  const night = asked.success ? asked.data : leagueToday();

  const plan = await loadPlan(captain.teamId, night);
  const roster = await planRoster(captain.teamId, captain.division, plan);

  return (
    <>
      <div className="page-head planner-head">
        <div>
          <div className="kicker">{longDate(night)}</div>
          <h1>Practice planner</h1>
        </div>
        <Form action="/planner" className="night-form">
          <input key={night} type="date" name="date" defaultValue={night} aria-label="Practice date" required />
          <button className="button secondary small">Open</button>
        </Form>
      </div>

      {/* The key starts the planner fresh when the captain switches dates. */}
      <Planner
        key={night}
        night={night}
        heading={{ team: captain.teamName, date: longDate(night) }}
        roster={roster}
        formats={matchFormats(captain.division)}
        saved={plan}
      />
    </>
  );
}
