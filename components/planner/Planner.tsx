"use client";

import { useState, useTransition } from "react";
import { saveNight } from "@/app/(app)/planner/actions.ts";
import { assign, setPlaying, type Plan, type PlanPlayer } from "@/lib/planner/plan.ts";
import type { PlanHeading } from "@/lib/planner/pdf.ts";
import type { Format } from "@/lib/scouting.ts";
import { GameCounts } from "./GameCounts.tsx";
import { PlayerPicker } from "./PlayerPicker.tsx";
import { RoundCard } from "./RoundCard.tsx";

type Props = { night: string; heading: PlanHeading; roster: PlanPlayer[]; formats: Format[][]; saved: Plan };

/** Plans one practice: who's playing, who pairs up each round, and how many games everyone gets. */
export function Planner({ night, heading, roster, formats, saved }: Props) {
  const [plan, setPlan] = useState(saved);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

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
      download(await planPdf(heading, plan, formats), `practice-${night}.pdf`);
    } catch (err) {
      console.error("PDF export failed:", err);
      setProblem("Couldn't make the PDF. Refresh the page and try again.");
    }
  };

  const playing = roster.filter((p) => plan.playing.includes(p.name));

  return (
    <>
      <div className="planner-bar">
        <span className={problem ? "error" : "sub"} role="status">
          {saving ? "Saving…" : (problem ?? "Changes save automatically")}
        </span>
        <button className="button small" onClick={exportPdf}>
          Download PDF
        </button>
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
