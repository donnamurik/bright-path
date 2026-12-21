"use client";

import { mainButton } from "@/app/ui-styles";
import "./globals.css";

/**
 * Like error.tsx, but for a problem in the parts every page shares (the header, the menu, the
 * account button), for example when the login check takes too long. It replaces
 * the whole page, so it has its own page shell. "Try Again" loads the page again.
 */
export default function GlobalError({ error }: { error: unknown }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  if (digest) console.error("Page couldn't finish. Reference:", digest);
  return (
    <html lang="en">
      <body className="bg-white font-sans text-ink antialiased">
        <title>Taking Longer Than Usual · Bright Path</title>
        <main id="main" className="mx-auto max-w-2xl px-4 py-12">
          <h1 className="font-display text-3xl font-black text-ink">Taking Longer Than Usual</h1>
          <p className="mt-4 text-ink">
            This is taking longer than usual, or something didn&rsquo;t work. Please try again in a moment.
          </p>
          <button
            type="button"
            // Load the whole page again from the server (the shared parts are what failed)
            onClick={() => window.location.reload()}
            className={"mt-6 " + mainButton}
          >
            Try Again
          </button>
        </main>
      </body>
    </html>
  );
}
