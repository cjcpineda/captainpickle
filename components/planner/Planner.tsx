"use client";

import { useState, useTransition } from "react";
import { saveNight } from "@/app/(app)/planner/actions.ts";
import { assign, setPlaying, type Plan, type PlanPlayer } from "@/lib/planner/plan.ts";
import { planWorkbook } from "@/lib/planner/workbook.ts";
import type { Format } from "@/lib/scouting.ts";
import { GameCounts } from "./GameCounts.tsx";
import { PlayerPicker } from "./PlayerPicker.tsx";
import { RoundCard } from "./RoundCard.tsx";

type Props = { night: string; title: string; roster: PlanPlayer[]; formats: Format[][]; saved: Plan };

/** Plans one night: who's playing, who pairs up each round, and how many games everyone gets. */
export function Planner({ night, title, roster, formats, saved }: Props) {
  const [plan, setPlan] = useState(saved);
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  // Every change saves itself, so there's no Save button to forget.
  const update = (next: Plan) => {
    setPlan(next);
    startSaving(async () => {
      const ok = await saveNight(night, next).catch(() => false);
      setFailed(!ok);
    });
  };

  const playing = roster.filter((p) => plan.playing.includes(p.name));

  return (
    <>
      <div className="planner-bar">
        <span className={failed ? "error" : "sub"} role="status">
          {saving ? "Saving…" : failed ? "Couldn't save. Check your connection, then change any spot to try again." : "Changes save automatically"}
        </span>
        <button className="button small" onClick={() => download(planWorkbook(title, plan, formats), `lineup-${night}.xlsx`)}>
          Export to Excel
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

function download(bytes: Uint8Array<ArrayBuffer>, fileName: string) {
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: fileName });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // some phones read the file after the click returns
}
