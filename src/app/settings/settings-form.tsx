"use client";

import { useActionState, useState } from "react";
import { saveSettings, type SettingsState } from "./actions";

const initialState: SettingsState = { message: null, error: null };

/**
 * Notification Settings. Each choice says what they'll get and how often before
 * they turn it on (teen guidelines, NN/g #106). readOnly: an admin using "View as".
 */
export function SettingsForm({
  emailOn,
  alertsOn,
  showAlerts,
  emailWhat,
  readOnly,
}: {
  emailOn: boolean;
  alertsOn: boolean;
  /** New-message alerts: everyone in chats (not parents) */
  showAlerts: boolean;
  /** What the emails are, for this role */
  emailWhat: string;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveSettings, initialState);
  const [email, setEmail] = useState(emailOn);
  const [alerts, setAlerts] = useState(alertsOn);

  return (
    <form action={formAction} className="mt-6 grid gap-5">
      <fieldset disabled={readOnly} className="grid gap-5">
        <legend className="sr-only">Notification settings</legend>

        <div className="rounded-lg border border-t-8 border-grey/40 border-t-teal bg-white p-5">
          <div className="flex items-start gap-3">
            <input
              id="setting-email"
              type="checkbox"
              name="email"
              checked={email}
              onChange={(e) => setEmail(e.target.checked)}
              aria-describedby="setting-email-hint"
              className="mt-1 size-5 shrink-0 accent-brand"
            />
            <div>
              <label htmlFor="setting-email" className="font-display text-xl font-black text-ink">
                Emails from the Bright Path team
              </label>
              <p id="setting-email-hint" className="mt-1 text-ink">
                {emailWhat}
              </p>
            </div>
          </div>
        </div>

        {showAlerts && (
          <div className="rounded-lg border border-t-8 border-grey/40 border-t-brand bg-white p-5">
            <div className="flex items-start gap-3">
              <input
                id="setting-alerts"
                type="checkbox"
                name="alerts"
                checked={alerts}
                onChange={(e) => setAlerts(e.target.checked)}
                aria-describedby="setting-alerts-hint"
                className="mt-1 size-5 shrink-0 accent-brand"
              />
              <div>
                <label htmlFor="setting-alerts" className="font-display text-xl font-black text-ink">
                  New-message alerts
                </label>
                <p id="setting-alerts-hint" className="mt-1 text-ink">
                  An email that says you have a new message in a group chat or a one-on-one conversation, or that
                  someone reacted to yours, never what it says. At most one per conversation until you open it, and none
                  during quiet hours.
                  {!email && " Turn on emails above to get these."}
                </p>
              </div>
            </div>
          </div>
        )}
      </fieldset>

      {state.error && (
        <p role="alert" className="font-bold text-cranberry">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="rounded border border-teal bg-cream p-3 font-bold text-ink">
          {state.message}
        </p>
      )}

      {!readOnly && (
        <button
          type="submit"
          disabled={pending}
          className="justify-self-start rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save my settings"}
        </button>
      )}
    </form>
  );
}
