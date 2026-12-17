"use client";

import { useState } from "react";

type Props = { label: string; question: string; confirm: string; disabled?: boolean; onConfirm: () => void };

/** A button that asks "are you sure?" before it does anything. */
export function ConfirmButton({ label, question, confirm, disabled, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button className="button secondary small" disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }

  return (
    <div className="confirm" role="alertdialog" aria-label={label}>
      <p>{question}</p>
      <div className="actions">
        <button
          className="button danger small"
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {confirm}
        </button>
        <button className="button secondary small" onClick={() => setAsking(false)} autoFocus>
          Cancel
        </button>
      </div>
    </div>
  );
}
