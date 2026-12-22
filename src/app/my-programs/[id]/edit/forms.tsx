"use client";

import { HelpNote } from "@/app/help-note";
import { mainButton } from "@/app/ui-styles";
import { HelpLinkText } from "@/app/help-link-text";
import { useActionState } from "react";
import { CHAT_LINK_LIMIT, LOCATION_LIMIT, NOTE_LIMIT, PLAN_LIMIT, SESSION_KINDS, SUMMARY_LIMIT, type SessionKind } from "@/lib/group-limits";
import { saveChatLinks, saveGroupPlan, saveSession, type FormState } from "../actions";

const field =
  "mt-1 block w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";
const button = mainButton;

const fresh: FormState = { error: null, message: null, savedAt: 0 };

/** Saved, or why not (the automatic check's reason, or a length) */
function Result({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p role="alert" className="font-bold text-cranberry">
        <HelpLinkText text={state.error} />
      </p>
    );
  }
  if (state.message) {
    return (
      <p role="status" className="font-bold text-ink">
        <HelpLinkText text={state.message} />
      </p>
    );
  }
  return null;
}

/**
 * The group's summary and plan for the season. If a save is refused, what was typed
 * stays in the boxes (state.values), so nothing is lost. `version` is when the plan was last
 * saved, so a save can tell if someone else saved in the meantime.
 */
export function GroupPlanForm({
  classId,
  summary,
  plan,
  version,
}: {
  classId: string;
  summary: string;
  plan: string;
  version: string;
}) {
  const [state, action, pending] = useActionState(saveGroupPlan, fresh);
  const typed = state.values;
  return (
    <form action={action} className="mt-4 grid gap-4">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="version" value={version} />
      <label className="font-bold text-ink">
        Summary
        <span className="block font-normal">One or two sentences about the group&rsquo;s project.</span>
        <textarea name="summary" rows={3} maxLength={SUMMARY_LIMIT} defaultValue={typed?.summary ?? summary} className={field} />
      </label>
      <label className="font-bold text-ink">
        The plan
        <span className="block font-normal">
          The project, helpful links and notes. The items the students tick off go in the Plan Checklist below. Start a line
          with # for a heading, ## for a smaller heading, or - for a bullet point. Web addresses become links.
        </span>
        <textarea
          name="plan"
          rows={16}
          maxLength={PLAN_LIMIT}
          defaultValue={typed?.plan ?? plan}
          className={field + " font-mono text-sm"}
        />
      </label>
      <HelpNote>
        Everyone in the group can see this. Like everything in the app, it&rsquo;s checked automatically before it&rsquo;s
        saved: no phone numbers, emails, social media or unkind words.
      </HelpNote>
      <Result state={state} />
      <div>
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Saving…" : "Save the Summary and Plan"}
        </button>
      </div>
    </form>
  );
}

/** One Saturday: what kind of day, where, and the "This week" note */
export function SessionForm({
  classId,
  sessionId,
  label,
  kind,
  location,
  notes,
}: {
  classId: string;
  sessionId: string;
  /** "Saturday, Nov 21, 10:00 AM" */
  label: string;
  kind: SessionKind;
  location: string;
  notes: string;
}) {
  const [state, action, pending] = useActionState(saveSession, fresh);
  // If a save is refused, what was typed stays in the boxes
  const typed = state.values;
  return (
    <form action={action} aria-label={label} className="grid gap-3 rounded-lg border border-grey/40 bg-white p-4 sm:grid-cols-2">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <p className="font-bold text-ink sm:col-span-2">{label}</p>
      <label className="font-bold text-ink">
        What kind of day
        <select name="kind" defaultValue={typed?.kind ?? kind} className={field + " min-h-11"}>
          {SESSION_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      <label className="font-bold text-ink">
        Where (if not the usual place)
        <input name="location" maxLength={LOCATION_LIMIT} defaultValue={typed?.location ?? location} className={field + " min-h-11"} />
      </label>
      <label className="font-bold text-ink sm:col-span-2">
        This week
        <textarea name="notes" rows={2} maxLength={NOTE_LIMIT} defaultValue={typed?.notes ?? notes} className={field} />
      </label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Saving…" : "Save"}
          <span className="sr-only"> {label}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/**
 * The group's Slack and WhatsApp links, admins only. Only organization-run channels that
 * staff can see. An empty box removes that link.
 */
export function ChatLinksForm({ classId, slack, whatsapp }: { classId: string; slack: string; whatsapp: string }) {
  const [state, action, pending] = useActionState(saveChatLinks, fresh);
  const typed = state.values;
  return (
    <form action={action} className="mt-4 grid gap-4">
      <input type="hidden" name="classId" value={classId} />
      <label className="font-bold text-ink">
        Slack channel link
        <span className="block font-normal">A slack.com link to the group&rsquo;s channel in the program workspace.</span>
        <input
          name="slack"
          type="url"
          inputMode="url"
          maxLength={CHAT_LINK_LIMIT}
          placeholder="https://…slack.com/…"
          defaultValue={typed?.slack ?? slack}
          className={field + " min-h-11"}
        />
      </label>
      <label className="font-bold text-ink">
        WhatsApp group invite link (optional)
        <span className="block font-normal">
          Only if this group has its own WhatsApp group. The Bright Path WhatsApp group for everyone is set on the admin
          home page. Starts with https://chat.whatsapp.com/
        </span>
        <input
          name="whatsapp"
          type="url"
          inputMode="url"
          maxLength={CHAT_LINK_LIMIT}
          placeholder="https://chat.whatsapp.com/…"
          defaultValue={typed?.whatsapp ?? whatsapp}
          className={field + " min-h-11"}
        />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Saving…" : "Save the chat links"}
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}
