"use client";

import { mainButton } from "@/app/ui-styles";
import { HelpLinkText } from "@/app/help-link-text";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { CLIENT_LIMIT, DELIVERABLES, DESCRIPTION_LIMIT, FEEDBACK_LIMIT, NOTES_LIMIT, PROJECT_FIELDS, TITLE_LIMIT } from "@/lib/project-limits";
import { addFeedback, saveNotes, saveProject, type ProjectFormState } from "./actions";
import { Check } from "lucide-react";
import { fieldColor } from "@/lib/field-colors";
import { FieldTag, Progress } from "./project-bits";

const input =
  "mt-1 block w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";
const button = mainButton;

const fresh: ProjectFormState = { error: null, message: null, savedAt: 0 };

/** Saved, or why not (the automatic check's reason, or a length) */
function Result({ state }: { state: ProjectFormState }) {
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
 * A group's project: name, field tag, description and steps, one per line. If a save
 * is refused, what was typed stays in the boxes (state.values). `version` is when the project
 * was last saved, so a save can tell if someone else saved in the meantime.
 * Design (Dec 10): the form in a card with a red edge, the career field as chips, and
 * beside it a live "Preview: What the Students See" that updates as you type. `doneSteps`: the steps
 * already ticked, so the preview shows them done (a step keeps its tick if its wording stays).
 */
export function ProjectForm({
  classId,
  projectId,
  version,
  title,
  field,
  description,
  steps,
  doneSteps = [],
  side,
  client = "",
  deliverable = "",
  isTeam = false,
}: {
  /** A team's brief (Dec 17) */
  client?: string;
  deliverable?: string;
  /** A project team's brief: shows the client, deliverable and role hints (career groups don't have them) */
  isTeam?: boolean;
  classId: string;
  /** "" for a new project */
  projectId: string;
  version: string;
  title: string;
  field: string;
  description: string;
  /** One step per line */
  steps: string;
  doneSteps?: string[];
  /** Shown under the preview (Feedback for the Students) */
  side?: ReactNode;
}) {
  const [state, action, pending] = useActionState(saveProject, fresh);
  const [, startSaving] = useTransition();
  const typed = state.values;
  const [draft, setDraft] = useState({
    title: typed?.title ?? title,
    field: typed?.field ?? field,
    description: typed?.description ?? description,
    steps: typed?.steps ?? steps,
    client: typed?.client ?? client,
    deliverable: typed?.deliverable ?? deliverable,
  });
  const set = (key: keyof typeof draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value }));
  // Cleaned the same way the server saves them (src/app/projects/actions.ts), so the preview is
  // exactly what the students see; a done step keeps its tick on its first matching line only
  const lines = draft.steps
    .split("\n")
    .map((l) => l.replace(/^\s*[-*]\s*/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const left = [...doneSteps];
  const ticked = lines.map((l) => {
    const n = left.indexOf(l);
    if (n === -1) return false;
    left.splice(n, 1);
    return true;
  });
  const doneCount = ticked.filter(Boolean).length;
  const previewTitle = draft.title.replace(/\s+/g, " ").trim();

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
      {/* Submitted through a transition, not form action=, so React doesn't reset the form after a
          save: the boxes and chips are controlled, and a reset would put the hidden radio back to
          the old field while the chips show the new one (from the code review) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startSaving(() => action(data));
        }}
        className="grid gap-4 rounded-lg border border-grey/40 border-t-[6px] border-t-brand bg-white p-5"
      >
        <input type="hidden" name="classId" value={classId} />
        <input type="hidden" name="projectId" value={projectId} />
        <input type="hidden" name="version" value={version} />
        <label className="font-bold text-ink">
          Project name
          <input name="title" required maxLength={TITLE_LIMIT} value={draft.title} onChange={set("title")} className={input + " min-h-11"} />
        </label>
        <fieldset>
          <legend className="font-bold text-ink">Career field</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {PROJECT_FIELDS.map((f) => (
              <label
                key={f.value}
                className={
                  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded border-2 px-3 font-bold text-ink has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal " +
                  (draft.field === f.value ? `${fieldColor(f.value).border} bg-cream` : "border-grey/60 bg-white")
                }
              >
                <input type="radio" name="field" value={f.value} checked={draft.field === f.value} onChange={set("field")} className="sr-only" />
                <span aria-hidden="true" className={`size-3 rounded-full ${fieldColor(f.value).dot}`} />
                {f.label}
              </label>
            ))}
          </div>
        </fieldset>
        {isTeam && (
          <>
        <label className="font-bold text-ink">
          Client (optional)
          <span className="block font-normal">For a project team&rsquo;s brief: the client the team works for. Their industry mentor plays the client.</span>
          <input name="client" maxLength={CLIENT_LIMIT} value={draft.client} onChange={set("client")} className={input + " min-h-11"} />
        </label>
        <fieldset>
          <legend className="font-bold text-ink">What the team delivers (optional)</legend>
          <div className="mt-2 grid gap-2">
            {[{ value: "", label: "The team chooses", about: "Build, Pitch or Present" }, ...DELIVERABLES].map((d) => (
              <label key={d.value || "choose"} className="grid min-h-11 cursor-pointer grid-cols-[auto_1fr] items-start gap-x-3 font-bold text-ink">
                <input type="radio" name="deliverable" value={d.value} checked={draft.deliverable === d.value} onChange={set("deliverable")} className="mt-1 size-5 accent-brand" />
                {d.label}
                <span className="col-start-2 block font-normal">{d.about}</span>
              </label>
            ))}
          </div>
        </fieldset>
          </>
        )}
        <label className="font-bold text-ink">
          What the project is
          <span className="block font-normal">A few sentences about what the group is making or doing, and why.</span>
          <textarea name="description" rows={5} maxLength={DESCRIPTION_LIMIT} value={draft.description} onChange={set("description")} className={input} />
        </label>
        <label className="font-bold text-ink">
          Steps
          <span className="block font-normal">
            One step per line, in order. Steps that keep the same wording stay ticked when you save.
            {isTeam && (
              <>
                {" "}
                Start a step with a role to give it to that role, like &ldquo;Builder: Make the first version&rdquo; (Project
                Manager, Researcher, Builder or Client Lead).
              </>
            )}
          </span>
          <textarea name="steps" rows={8} value={draft.steps} onChange={set("steps")} className={input} />
        </label>
        <p className="text-sm text-ink">
          Everyone in the group can see this. Like everything in the app, it&rsquo;s checked automatically before it&rsquo;s
          saved: no phone numbers, emails, social media or unkind words.
        </p>
        <Result state={state} />
        <div>
          <button type="submit" disabled={pending} className={button}>
            {pending ? "Saving…" : "Save the Project"}
          </button>
        </div>
      </form>

      <div className="grid gap-6">
        {/* What the students will see, as you type. Open by default; Hide closes it. */}
        <details open className="group rounded-lg border-2 border-dashed border-grey bg-cream p-5">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-bold text-ink [&::-webkit-details-marker]:hidden">
            Preview: What the Students See
            <span aria-hidden="true" className="rounded border border-ink bg-white px-3 py-1 text-sm">
              <span className="group-open:hidden">Show</span>
              <span className="hidden group-open:inline">Hide</span>
            </span>
          </summary>
          <p className="mt-1 text-sm text-ink">It updates as you type. Save to share it with the group.</p>
          <div className={`mt-3 rounded-lg border border-grey/40 border-t-[6px] bg-white p-4 text-ink ${fieldColor(draft.field).top}`}>
            <p className="font-display text-xl font-black">{previewTitle || "Project name"}</p>
            {draft.field && (
              <p className="mt-2">
                <FieldTag field={draft.field} />
              </p>
            )}
            {draft.description && <p className="mt-3 whitespace-pre-line">{draft.description}</p>}
            {lines.length > 0 && (
              <>
                <div className="mt-3">
                  <Progress done={doneCount} total={lines.length} field={draft.field} />
                </div>
                <ol className="mt-3 grid gap-2">
                  {lines.map((l, n) => (
                    <li key={`${n}-${l}`} className="flex items-center gap-3">
                      {ticked[n] ? (
                        <span aria-hidden="true" className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full ${fieldColor(draft.field).dot}`}>
                          <Check className="size-4 text-white" strokeWidth={3} />
                        </span>
                      ) : (
                        <span aria-hidden="true" className="inline-block size-6 shrink-0 rounded-full border-2 border-dashed border-grey" />
                      )}
                      <span className={ticked[n] ? "font-bold" : undefined}>{l}</span>
                      <span className="sr-only">{ticked[n] ? " (done)" : " (to do)"}</span>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        </details>
        {side}
      </div>
    </div>
  );
}

/** Feedback on the group's work (the group's mentors, facilitators and admins) */
export function FeedbackForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(addFeedback, fresh);
  return (
    <form action={action} className="mt-4 grid gap-3">
      <input type="hidden" name="projectId" value={projectId} />
      <label className="font-bold text-ink">
        Your feedback
        <span className="block font-normal">What&rsquo;s going well, and one idea for the next step.</span>
        <textarea name="body" rows={3} maxLength={FEEDBACK_LIMIT} defaultValue={state.values?.body ?? ""} className={input} />
      </label>
      <Result state={state} />
      <div>
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Adding…" : "Add Feedback"}
        </button>
      </div>
    </form>
  );
}

/**
 * Where a draft of the notes is kept in this browser: per person and per project, so on a shared
 * laptop one student never sees (or saves) another's draft (code review)
 */
const draftKey = (personId: string, projectId: string) => `project-notes-draft:${personId}:${projectId}`;

/** version: the saved notes the draft started from */
type Draft = { text: string; version: string };

function readDraft(key: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(key);
    const draft = raw ? (JSON.parse(raw) as Draft) : null;
    return draft && typeof draft.text === "string" && typeof draft.version === "string" ? draft : null;
  } catch {
    return null; // private window or storage turned off: no drafts, the form still works
  }
}

function writeDraft(key: string, draft: Draft | null) {
  try {
    if (draft) window.localStorage.setItem(key, JSON.stringify(draft));
    else window.localStorage.removeItem(key);
  } catch {
    // no drafts in this browser: nothing to do
  }
}

/** The same text as the server saves it (line breaks as one character, no spaces at the ends) */
const tidy = (text: string) => text.replace(/\r\n?/g, "\n").trim();
const same = (a: string, b: string) => tidy(a) === tidy(b);

/**
 * The group's shared notes: everyone in the group edits them. As they type, a draft
 * is kept in this browser (NN/g teen guideline #21), so nothing is lost if the page closes; it
 * comes back when they return. If someone saved the notes since their draft started, it still
 * comes back, with a note to check it against the saved notes above before saving. Once their
 * text is saved, the draft is removed (unless they kept typing during the save).
 * `version` is when the notes were last saved ("" if never).
 */
export function NotesForm({
  projectId,
  personId,
  notes,
  version,
}: {
  projectId: string;
  /** Who is editing: drafts belong to one person */
  personId: string;
  notes: string;
  version: string;
}) {
  const [state, action, pending] = useActionState(saveNotes, fresh);
  const key = draftKey(personId, projectId);
  const box = useRef<HTMLTextAreaElement>(null);
  // The note about a draft that came back: shown or hidden directly, after the page loads
  const restoredNote = useRef<HTMLSpanElement>(null);
  const restoredText = useRef<HTMLSpanElement>(null);
  const showRestored = (text: string | null) => {
    if (restoredText.current && text) restoredText.current.textContent = text;
    if (restoredNote.current) restoredNote.current.hidden = !text;
  };
  // The version their typing is based on: the page's, or the one their own save just made
  const base = useRef(version);

  // After the page loads: bring back their draft, if it differs from the saved notes
  useEffect(() => {
    base.current = version;
    const draft = readDraft(key);
    if (!draft) return;
    if (same(draft.text, notes)) {
      writeDraft(key, null); // nothing new in it
      return;
    }
    if (box.current) box.current.value = draft.text;
    showRestored(
      draft.version === version
        ? "Your unsaved changes were brought back."
        : "Your unsaved changes were brought back. Someone saved the notes since you started: check yours against the notes above before saving.",
    );
  }, [key, version, notes]);

  // Saved: remove the draft, unless they kept typing during the save (then it moves to the new version)
  useEffect(() => {
    if (!state.message || state.version === undefined) return;
    base.current = state.version;
    const draft = readDraft(key);
    const submitted = state.values?.submitted ?? "";
    if (!draft || same(draft.text, submitted)) writeDraft(key, null);
    else writeDraft(key, { text: draft.text, version: state.version });
    showRestored(null);
  }, [state.message, state.version, state.savedAt, state.values, key]);

  function discard() {
    writeDraft(key, null);
    if (box.current) box.current.value = notes;
    showRestored(null);
  }

  return (
    <form action={action} className="mt-4 grid gap-3">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="version" value={version} />
      <label className="font-bold text-ink">
        Our notes
        <span className="block font-normal">
          Ideas, questions and plans for the group. Start a line with # for a heading or - for a bullet point.
        </span>
        <textarea
          ref={box}
          name="notes"
          rows={10}
          maxLength={NOTES_LIMIT}
          defaultValue={state.values?.notes ?? notes}
          onChange={(e) => writeDraft(key, { text: e.target.value, version: base.current })}
          className={input}
        />
      </label>
      <p role="status" className="text-sm text-ink">
        <span ref={restoredNote} hidden className="flex flex-wrap items-center gap-3">
          <span ref={restoredText} />
          <button
            type="button"
            onClick={discard}
            className="inline-flex min-h-11 items-center font-bold underline decoration-brand decoration-2 underline-offset-4"
          >
            Discard them
          </button>
        </span>
      </p>
      <p className="text-sm text-ink">
        Everyone in the group can see the notes. Like everything in the app, they&rsquo;re checked automatically before
        they&rsquo;re saved.
      </p>
      <Result state={state} />
      <div>
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Saving…" : "Save the Notes"}
        </button>
      </div>
    </form>
  );
}
