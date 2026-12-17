"use client";

import { useState } from "react";

/** A button that asks "are you sure?" before clearing the whole plan. */
export function ClearAll({ date, disabled, onClear }: { date: string; disabled: boolean; onClear: () => void }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button className="button secondary small" disabled={disabled} onClick={() => setConfirming(true)}>
        Clear all
      </button>
    );
  }

  return (
    <div className="clear-confirm" role="alertdialog" aria-label="Clear everything?">
      <p>Are you sure? This clears every player and pair for {date}.</p>
      <div className="actions">
        <button
          className="button danger small"
          onClick={() => {
            setConfirming(false);
            onClear();
          }}
        >
          Yes, clear all
        </button>
        <button className="button secondary small" onClick={() => setConfirming(false)} autoFocus>
          Cancel
        </button>
      </div>
    </div>
  );
}
