import { formatPostTime } from "@/lib/community";
import type { AdminAction, Person } from "@/lib/review";
import { ROLE_LABEL } from "@/lib/roles";

/**
 * One admin action as a line of text, on the Review tab and the audit log:
 * "Nov 19, 2:15 PM: Avery Admin (admin) hid a post by Maya Rivera (student) ("…")", or for a
 * suspension: "Nov 19, 2:15 PM: Avery Admin (admin) suspended Maya Rivera (student) for 1 day".
 */
export function ActionLine({ action: a }: { action: AdminAction }) {
  if (a.kind === "person") {
    return (
      <>
        <time dateTime={a.created_at}>{formatPostTime(a.created_at)}</time>
        {": "}
        {personLabel(a.admin)} {PERSON_WORDS[a.action] ?? a.action} {personLabel(a.author)}
        {a.action === "suspend" && a.note && <> for {a.note}</>}
      </>
    );
  }
  return (
    <>
      <time dateTime={a.created_at}>{formatPostTime(a.created_at)}</time>
      {": "}
      {personLabel(a.admin)} {ACTION_WORDS[a.action] ?? a.action} a {a.kind}
      {a.author && <> by {personLabel(a.author)}</>}
      {a.content && <span className="text-ink/80"> (&ldquo;{shorten(a.content)}&rdquo;)</span>}
    </>
  );
}

/** Actions on a post or comment (warn, suspend and lift are about a person: PERSON_WORDS) */
const ACTION_WORDS: Partial<Record<AdminAction["action"], string>> = {
  allow: "allowed",
  hide: "hid",
  show: "showed again",
  remove: "removed",
  dismiss: "marked no action needed on a report about",
};

/** Suspensions are about a person, not a post (part 2). ("warned" is kept for any old entries.) */
const PERSON_WORDS: Partial<Record<AdminAction["action"], string>> = {
  warn: "warned",
  suspend: "suspended",
  lift: "lifted the suspension of",
};

/** "Maya Rivera (student)", or "someone no longer in the app" */
export function personLabel(p: Person) {
  return p ? `${p.name} (${ROLE_LABEL[p.role]})` : "someone no longer in the app";
}

export function shorten(text: string, length = 80) {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}
