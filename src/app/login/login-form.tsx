"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useSearchParams } from "next/navigation";
import type { DemoAccountOption } from "@/lib/demo";
import { GOOGLE_FAILED, GOOGLE_REFUSED } from "@/lib/staff-google";
import { IDLE_MINUTES } from "../idle-logout";
import { demoLogin, sendLoginLink, signInWithGoogle, type DemoLoginState, type LinkState } from "./actions";

const field =
  "mt-1 block w-full rounded border border-grey px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

/** Full-width brand-color button. White on the brand color uses text-xl font-bold. */
const redButton =
  "w-full rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50";

/** Full-width black button: the demo login on the landing page (Dec 1), apart from the real red ones */
const inkButton =
  "w-full rounded bg-ink px-6 py-3 text-xl font-bold text-white hover:bg-ink/80 disabled:cursor-not-allowed disabled:opacity-50";

const initialLinkState: LinkState = { sent: false, error: null };

/** Email only: we send a login link. Runs in the browser so it can show "Sending…" and the result. */
export function LoginForm() {
  const [state, formAction, pending] = useActionState(sendLoginLink, initialLinkState);
  const describedBy = ["login-hint", state.error ? "login-error" : state.sent ? "login-sent" : null]
    .filter(Boolean)
    .join(" ");

  // After an automatic logout, say why, in plain words
  const loggedOutForIdle = useSearchParams().get("idle") === "1";

  return (
    <form action={formAction} className="mt-6 grid gap-4">
      {loggedOutForIdle && !state.sent && (
        <p role="status" className="rounded border border-teal bg-cream p-3 text-ink">
          You were logged out after {IDLE_MINUTES} minutes without activity. Enter your email to log
          back in.
        </p>
      )}
      <label className="font-bold text-ink">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.org"
          required
          aria-describedby={describedBy}
          className={field}
        />
        <span id="login-hint" className="mt-1 block font-normal text-ink/80">
          The email address your invitation was sent to.
        </span>
      </label>

      {/* role="alert" / role="status" make screen readers announce the result */}
      {state.error && (
        <p id="login-error" role="alert" className="font-bold text-cranberry">
          {state.error}
        </p>
      )}
      {state.sent && (
        <p id="login-sent" role="status" className="rounded border border-teal bg-cream p-3 text-ink">
          <strong>Check your email.</strong> If there&rsquo;s an account for that address, we&rsquo;ve
          sent a login link. It works once. If nothing arrives in a few minutes, check your spam
          folder or try again.
        </p>
      )}

      <button type="submit" disabled={pending} className={redButton}>
        {pending ? "Sending…" : state.sent ? "Send another link" : "Email me a login link"}
      </button>
    </form>
  );
}

/** What the login page says when Google sign-in was turned away or didn't finish */
const GOOGLE_MESSAGES: Record<string, string> = {
  [GOOGLE_REFUSED]:
    "Google sign-in is only for staff with a example.org account in this app. Please use the email link instead.",
  [GOOGLE_FAILED]: "Google sign-in didn’t finish. Please try again, or use the email link.",
};

/** The Google button only starts the sign-in. The server checks it's staff when Google sends them back. */
function GoogleButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-describedby="google-hint" className={redButton}>
      {pending ? "Opening Google…" : "Continue with Google"}
    </button>
  );
}

/** "Continue with Google", for staff only. Everyone else uses the email link. */
export function GoogleSignIn() {
  const message = GOOGLE_MESSAGES[useSearchParams().get("google") ?? ""];

  return (
    <section aria-labelledby="google-heading" className="mt-6 border-t border-grey/40 pt-6">
      <h2 id="google-heading" className="font-display text-xl font-black text-ink">
        Staff
      </h2>
      {message && (
        <p role="alert" className="mt-2 font-bold text-cranberry">
          {message}
        </p>
      )}
      <form action={signInWithGoogle} className="mt-3 grid gap-2">
        <GoogleButton />
        <p id="google-hint" className="text-sm text-ink/80">
          Staff sign in with Google using their example.org account.
        </p>
      </form>
    </section>
  );
}

const initialDemoState: DemoLoginState = { error: null };

/**
 * PROTOTYPE ONLY: pick a demo account and log in without an email. dark: a black button (the landing
 * page, Dec 1), so it's clearly apart from the real red login buttons.
 */
export function DemoLoginForm({ accounts, dark = false }: { accounts: DemoAccountOption[]; dark?: boolean }) {
  const [state, formAction, pending] = useActionState(demoLogin, initialDemoState);

  return (
    <form action={formAction} className="mt-4 grid gap-5">
      <label className="font-bold text-ink">
        Demo account
        <select
          name="profileId"
          required
          defaultValue=""
          aria-describedby={state.error ? "demo-error" : undefined}
          className={field}
        >
          <option value="" disabled>
            Choose a demo account…
          </option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
      </label>

      {state.error && (
        <p id="demo-error" role="alert" className="font-bold text-cranberry">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className={dark ? inkButton : redButton}
      >
        {pending ? "Logging in…" : "Log in as demo account"}
      </button>
    </form>
  );
}
