"use client";

import { linkButton } from "@/app/ui-styles";
import { useState, useTransition } from "react";
import { markGroupAlertReviewed } from "./group-alert-actions";

/** Admin, on Review: a group plan alert has been seen and followed up. */
export function GroupAlertButton({ checkId }: { checkId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setError(await markGroupAlertReviewed(checkId)))}
        className={linkButton}
      >
        {pending ? "Saving…" : "Mark as reviewed"}
        <span className="sr-only"> for this group plan alert</span>
      </button>
      {error && (
        <p role="alert" className="text-sm font-bold text-cranberry">
          {error}
        </p>
      )}
    </>
  );
}
