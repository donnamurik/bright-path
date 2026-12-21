"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { idleLogout } from "./login/actions";

/** Logged out after this long without activity (NN/g guideline #21: shared computers). */
export const IDLE_MINUTES = 30;
/** The warning shows this long before (accessibility: people must get a chance to stay). */
const WARNING_MINUTES = 2;

const IDLE_MS = IDLE_MINUTES * 60_000;
const WARN_AT_MS = IDLE_MS - WARNING_MINUTES * 60_000;
const STORAGE_KEY = "gim-last-active"; // shared by every open tab of the app

/**
 * Logs people out after 30 minutes without activity, for shared family and school
 * computers. Two minutes before, a notice asks "Still there?" with a Stay logged in
 * button (WCAG 2.2.1, Timing Adjustable). Activity in any open tab counts.
 * Only shown to people who are logged in with a profile (IdleLogoutForLoggedIn in account-nav.tsx).
 */
export function IdleLogout() {
  const [warning, setWarning] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const lastActive = useRef(0);
  const warningShown = useRef(false);

  useEffect(() => {
    function readShared() {
      try {
        return Number(window.localStorage.getItem(STORAGE_KEY)) || 0;
      } catch {
        return 0;
      }
    }
    function markActive() {
      const now = Date.now();
      // Don't write more than every 10 seconds (mouse moves happen a lot)
      if (now - lastActive.current < 10_000) return;
      lastActive.current = now;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(now));
      } catch {
        // Private windows can block storage; this tab still keeps its own time
      }
    }
    function onActivity() {
      // While the notice is open, only "Stay logged in" counts, so it isn't missed
      if (!warningShown.current) markActive();
    }

    lastActive.current = 0;
    markActive();

    const events = ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"] as const;
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));

    const timer = window.setInterval(() => {
      const idle = Date.now() - Math.max(lastActive.current, readShared());
      if (idle >= IDLE_MS) {
        window.clearInterval(timer);
        startTransition(() => idleLogout());
      } else if (idle >= WARN_AT_MS) {
        if (!warningShown.current) {
          warningShown.current = true;
          setWarning(true);
        }
      } else if (warningShown.current) {
        // Someone was active in another tab: close the notice here too
        warningShown.current = false;
        setWarning(false);
      }
    }, 5_000);

    // Lets the tests know the timer has started (the dialog exists before this code runs)
    dialog.current?.setAttribute("data-timer", "on");

    return () => {
      window.clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, onActivity));
    };
  }, []);

  // Open or close the browser's built-in dialog (it handles focus and Escape for us)
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (warning && !d.open) d.showModal();
    if (!warning && d.open) d.close();
  }, [warning]);

  function stay() {
    warningShown.current = false;
    setWarning(false);
    const now = Date.now();
    lastActive.current = now;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(now));
    } catch {}
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="idle-title"
      aria-describedby="idle-text"
      onCancel={stay} // Escape counts as "stay"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-lg border border-grey/40 bg-white p-6 text-ink backdrop:bg-ink/50"
    >
      <h2 id="idle-title" className="font-display text-2xl font-black">
        Still There?
      </h2>
      <p id="idle-text" className="mt-2">
        You&rsquo;ll be logged out in about {WARNING_MINUTES} minutes because there hasn&rsquo;t been any
        activity. This keeps your account safe on shared computers.
      </p>
      <div className="mt-6 grid gap-2">
        <button
          type="button"
          onClick={stay}
          className="min-h-11 w-full rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink"
        >
          Stay logged in
        </button>
        <button
          type="button"
          onClick={() => startTransition(() => idleLogout())}
          className="min-h-11 w-full rounded border border-ink px-6 py-2 font-bold text-ink hover:bg-cream"
        >
          Log out now
        </button>
      </div>
    </dialog>
  );
}
