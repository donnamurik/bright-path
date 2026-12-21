"use client";

import { mainButton } from "@/app/ui-styles";
import { useEffect, useRef } from "react";

/**
 * Shown instead of a page that couldn't finish: most often because the database or
 * Bird took too long (src/lib/time-limits.ts), so the person never waits on a page that never
 * finishes loading. The header and menu stay. "Try Again" loads the page again.
 * On the live site the error's details are hidden (for privacy), so the wording covers any
 * failure. "Try Again" asks the server for the page again. Staff see what happened in the server log (without names, emails or phone numbers).
 */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);

  // Move to the message, so keyboard and screen reader users know the page changed
  useEffect(() => {
    heading.current?.focus();
    const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
    if (digest) console.error("Page couldn't finish. Reference:", digest);
  }, [error]);

  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-12">
      <h1 ref={heading} tabIndex={-1} className="font-display text-3xl font-black text-ink focus:outline-none">
        Taking Longer Than Usual
      </h1>
      <p className="mt-4 text-ink">
        This is taking longer than usual, or something didn&rsquo;t work. Please try again in a moment.
      </p>
      <button
        type="button"
        // Asks the server for the page again and shows it (Next.js's retry does both)
        onClick={() => retry()}
        className={"mt-6 " + mainButton}
      >
        Try Again
      </button>
    </main>
  );
}
