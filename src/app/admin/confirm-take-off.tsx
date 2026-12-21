"use client";

import { useState } from "react";
import { linkButton, removeButton } from "@/app/ui-styles";

/**
 * "Take Off" asks first (Dec 18): a question with Yes and Cancel in place, like "Delete this
 * comment?" in Community (no browser pop-up). Used on the admin Career Groups, Peer Groups and
 * Project Teams pages. children: the form's "Yes" submit button.
 */
export function ConfirmTakeOff({
  question,
  name,
  pending,
  label = "Take Off",
  children,
}: {
  question: string;
  name: string;
  pending: boolean;
  label?: string;
  children: React.ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={removeButton}>
        {label}
        <span className="sr-only">: {name}</span>
      </button>
    );
  }
  return (
    <div role="group" aria-label={question} className="flex flex-wrap items-center gap-3">
      <p className="font-bold text-ink">{question}</p>
      {children}
      <button type="button" disabled={pending} onClick={() => setAsking(false)} className={linkButton}>
        Cancel
      </button>
    </div>
  );
}
