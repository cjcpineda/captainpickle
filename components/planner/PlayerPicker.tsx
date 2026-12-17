import type { PlanPlayer } from "@/lib/planner/plan.ts";

type Props = {
  roster: PlanPlayer[];
  playing: string[];
  onToggle: (name: string, playing: boolean) => void;
  onAll: () => void;
};

/** Checkboxes for who's playing that night. */
export function PlayerPicker({ roster, playing, onToggle, onAll }: Props) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Who&apos;s playing</h2>
        <span className="sub">
          {playing.length} of {roster.length}{" "}
          <button className="button secondary small" onClick={onAll} disabled={playing.length === roster.length}>
            Check all
          </button>
        </span>
      </div>
      {roster.length === 0 ? (
        <p className="empty">No players yet. Sync from CPL on the Schedule page.</p>
      ) : (
        <div className="picker">
          {roster.map(({ name }) => (
            <label key={name}>
              <input type="checkbox" checked={playing.includes(name)} onChange={(e) => onToggle(name, e.target.checked)} />
              {name}
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
