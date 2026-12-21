"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { PersonPicture } from "@/app/person-picture";
import type { Person } from "@/lib/groups";
import { tickCheckin } from "./actions";

/**
 * Her girls, each with a "Checked in" tick for the next Saturday (Dec 16). A tick saves straight
 * away; if it can't, it goes back and the reason shows.
 */
export function CheckinList({
  groupId,
  saturday,
  girls,
  checked,
  readOnly,
}: {
  groupId: string;
  saturday: string | null;
  girls: Person[];
  checked: string[];
  readOnly: boolean;
}) {
  const [shown, setShown] = useOptimistic(new Set(checked), (now: Set<string>, change: { id: string; on: boolean }) => {
    const next = new Set(now);
    if (change.on) next.add(change.id);
    else next.delete(change.id);
    return next;
  });
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const done = girls.filter((g) => shown.has(g.id)).length;

  return (
    <>
      {saturday && (
        <p className="mt-3 font-bold text-ink" aria-live="polite">
          {done} of {girls.length} checked in
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 font-bold text-cranberry">
          {error}
        </p>
      )}
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {girls.map((g) => {
          const on = shown.has(g.id);
          return (
            <li key={g.id} data-girl={g.id} className={`flex items-center gap-3 rounded-lg border-2 bg-white p-3 text-ink ${on ? "border-teal" : "border-grey/40"}`}>
              <PersonPicture person={g} size="md" />
              <span className="min-w-0 flex-1 font-bold">{g.name}</span>
              {saturday && (
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={readOnly}
                    onChange={(e) => {
                      const want = e.target.checked;
                      setError(null);
                      start(async () => {
                        setShown({ id: g.id, on: want });
                        const problem = await tickCheckin(groupId, g.id, saturday, want);
                        if (problem) setError(problem);
                      });
                    }}
                    className="size-5 accent-teal"
                  />
                  <span className="text-sm">
                    {on && <Check aria-hidden="true" className="mr-1 inline size-4 text-teal" />}
                    Checked in<span className="sr-only">: {g.name}</span>
                  </span>
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
