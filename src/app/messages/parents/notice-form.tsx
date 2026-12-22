"use client";

import { useActionState, useState } from "react";
import { NOTICE_BODY_LIMIT, NOTICE_TITLE_LIMIT, type AudienceOptions } from "@/lib/parent-notice-limits";
import { sendParentNotice, type NoticeState } from "./actions";

const initialState: NoticeState = { message: null, error: null, savedAt: 0 };

const field =
  "mt-1 block w-full rounded border border-grey px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal disabled:bg-cream";

/**
 * The "Message Parents" form. Who it can go to comes from the server
 * (audienceOptions) and is checked again when it's sent. readOnly: an admin using "View as".
 * Every field keeps what they chose if sending is refused (for example by the safety check), so
 * "Also email it" never ticks itself again; after a message is sent, the fields start fresh
 * (they're keyed on savedAt). From the code review, Nov 28.
 */
export function NoticeForm({ options, readOnly }: { options: AudienceOptions; readOnly: boolean }) {
  const [state, formAction, pending] = useActionState(sendParentNotice, initialState);

  return (
    <form action={formAction} className="mt-6 grid gap-5 rounded-lg border border-t-8 border-grey/40 border-t-teal bg-white p-5">
      <Fields key={state.savedAt} options={options} readOnly={readOnly} />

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
          {pending ? "Sending…" : "Send to parents"}
        </button>
      )}
    </form>
  );
}

/** The fields, each kept in state (so a refused send changes nothing they chose) */
function Fields({ options, readOnly }: { options: AudienceOptions; readOnly: boolean }) {
  const [to, setTo] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [email, setEmail] = useState(true);

  return (
    <fieldset disabled={readOnly} className="grid gap-5">
      <legend className="sr-only">New message to parents</legend>

      {/* Each field's name is only its label; the hints are linked with aria-describedby */}
      <div>
        <label htmlFor="notice-to" className="font-bold text-ink">
          To
        </label>
        <select
          id="notice-to"
          name="to"
          required
          value={to}
          onChange={(e) => setTo(e.target.value)}
          aria-describedby="to-hint"
          className={field}
        >
          <option value="" disabled>
            Choose who it&rsquo;s for…
          </option>
          {options.canSendAll && <option value="all">All Bright Path parents</option>}
          {options.groups.length > 0 && (
            <optgroup label="A group's parents">
              {options.groups.map((g) => (
                <option key={g.id} value={`group:${g.id}`}>
                  {g.name} parents
                </option>
              ))}
            </optgroup>
          )}
          {options.families.length > 0 && (
            <optgroup label="One family">
              {options.families.map((f) => (
                <option key={f.studentId} value={`family:${f.studentId}`}>
                  {f.label}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <span id="to-hint" className="mt-1 block font-normal text-ink/80">
          Parents can read it, but can&rsquo;t reply in the app. Each message tells them to email the Program Office with
          questions.
        </span>
      </div>

      <div>
        <label htmlFor="notice-title" className="font-bold text-ink">
          Title
        </label>
        <input
          id="notice-title"
          name="title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={NOTICE_TITLE_LIMIT}
          placeholder="Bring your computers on Saturday"
          className={field}
        />
      </div>

      <div>
        <label htmlFor="notice-body" className="font-bold text-ink">
          Message
        </label>
        <textarea
          id="notice-body"
          name="body"
          required
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={NOTICE_BODY_LIMIT}
          aria-describedby="body-hint"
          className={field}
        />
        <span id="body-hint" className="mt-1 block font-normal text-ink/80">
          {body.length} of {NOTICE_BODY_LIMIT.toLocaleString()} characters. Checked automatically before it&rsquo;s sent, like
          every message in the app.
        </span>
      </div>

      <label className="flex min-h-11 items-center gap-3 text-ink">
        <input
          type="checkbox"
          name="email"
          checked={email}
          onChange={(e) => setEmail(e.target.checked)}
          className="size-5 accent-brand"
        />
        Also email it to parents who get emails
      </label>
    </fieldset>
  );
}
