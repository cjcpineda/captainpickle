"use client";

import { useState, useTransition } from "react";
import { deletePractice } from "@/app/(app)/practice/actions.ts";

/** The × on a practice session, which asks before deleting the session, its games and its file. */
export function DeleteSessionButton(
  { matchId, label, games, hasFile }: { matchId: number; label: string; games: number; hasFile: boolean },
) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button className="icon-button" aria-label={`Delete practice from ${label}`} onClick={() => setConfirming(true)}>
        ×
      </button>
    );
  }

  return (
    <div className="confirm-delete" role="alertdialog" aria-label={`Delete practice from ${label}?`}>
      <p>
        Are you sure you want to delete this practice from {label}? Its {games} games{hasFile ? " and the uploaded file" : ""} will be removed.
      </p>
      <div className="actions">
        <button
          className="button danger"
          disabled={pending}
          onClick={() => startTransition(() => deletePractice(matchId))}
        >
          {pending ? "Deleting…" : "Delete"}
        </button>
        <button className="button secondary" disabled={pending} onClick={() => setConfirming(false)} autoFocus>
          Cancel
        </button>
      </div>
    </div>
  );
}
