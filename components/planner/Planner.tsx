"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveNight } from "@/app/(app)/planner/actions.ts";
import { mixPairs } from "@/lib/planner/mix.ts";
import { assign, clearPlan, matchFormats, setCourts, setPlaying, type Plan, type PlanPlayer } from "@/lib/planner/plan.ts";
import type { PlanHeading } from "@/lib/planner/pdf.ts";
import { ConfirmButton } from "./ConfirmButton.tsx";
import { GameCounts } from "./GameCounts.tsx";
import { PlayerPicker } from "./PlayerPicker.tsx";
import { RoundCard } from "./RoundCard.tsx";

type Props = { night: string; heading: PlanHeading; roster: PlanPlayer[]; division: string | null; saved: Plan };

/** Plans one date: who's playing, who pairs up each round, and how many games everyone gets. */
export function Planner({ night, heading, roster, division, saved }: Props) {
  const [plan, setPlan] = useState(saved);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const router = useRouter();

  // Coming back to this tab loads the latest plan, so an old tab can't overwrite a co-captain's changes.
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);

  // Takes in a newly loaded plan, unless there are changes here that haven't been saved.
  const [loaded, setLoaded] = useState(saved);
  if (saved !== loaded && !saving && !problem) {
    setLoaded(saved);
    setPlan(saved);
  }

  // Every change saves itself, so there's no Save button to forget.
  const update = (next: Plan) => {
    setPlan(next);
    startSaving(async () => {
      const ok = await saveNight(night, next).catch(() => false);
      setProblem(ok ? null : "Couldn't save. Check your connection, then change any spot to try again.");
    });
  };

  // The PDF code is only loaded when it's needed, so the page stays quick to open.
  const exportPdf = async () => {
    try {
      const { planPdf } = await import("@/lib/planner/pdf.ts");
      download(await planPdf(heading, plan, formats), `${plan.kind}-${night}.pdf`);
    } catch (err) {
      console.error("PDF export failed:", err);
      setProblem("Couldn't make the PDF. Refresh the page and try again.");
    }
  };

  const playing = roster.filter((p) => plan.playing.includes(p.name));

  const pairs = plan.rounds[0].length;
  const formats = matchFormats(division, pairs);
  const spots = plan.rounds.flat(2);
  const picked = spots.filter(Boolean).length;

  return (
    <>
      <div className="planner-bar">
        <span className={problem ? "error" : "sub"} role="status">
          {saving ? "Saving…" : (problem ?? "Changes save automatically")}
        </span>
        <div className="actions">
          {plan.kind === "practice" && (
            <>
              {pairs < 6 ? (
                <button className="button secondary small" onClick={() => update(setCourts(plan, 3))}>
                  Add court 3
                </button>
              ) : (
                <ConfirmButton
                  label="Remove court 3"
                  question="Are you sure? This clears the pairs on court 3 in every round."
                  confirm="Yes, remove it"
                  onConfirm={() => update(setCourts(plan, 2))}
                />
              )}
              <button
                className="button secondary small"
                disabled={playing.length < 4 || picked === spots.length}
                title="Fills the empty spots with partners who haven't played together yet"
                onClick={() => update(mixPairs(plan, playing, formats))}
              >
                Mix pairs
              </button>
            </>
          )}
          <ConfirmButton
            label="Clear all"
            question={`Are you sure? This clears every player and pair for ${heading.date}.`}
            confirm="Yes, clear all"
            disabled={plan.playing.length === 0 && picked === 0}
            onConfirm={() => update(clearPlan(plan))}
          />
          <button className="button small" onClick={exportPdf}>
            Download PDF
          </button>
        </div>
      </div>

      <div className="grid planner-grid">
        <div className="stack">
          <PlayerPicker
            roster={roster}
            playing={plan.playing}
            onToggle={(name, isIn) => update(setPlaying(plan, name, isIn))}
            onAll={() => update({ ...plan, playing: roster.map((p) => p.name) })}
          />
          <div className="rounds">
            {formats.map((games, round) => (
              <RoundCard
                key={round}
                round={round}
                formats={games}
                plan={plan}
                playing={playing}
                onAssign={(game, spot, name) => update(assign(plan, round, game, spot, name))}
              />
            ))}
          </div>
        </div>
        <GameCounts plan={plan} formats={formats} />
      </div>
    </>
  );
}

function download(bytes: Uint8Array, fileName: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: fileName });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // some phones read the file after the click returns
}
