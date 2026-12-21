import type { Metadata } from "next";
import { NOTICE_REACTIONS } from "@/lib/parent-notice-limits";
import Link from "next/link";
import { Suspense } from "react";
import { LiveRefresh } from "@/app/live-refresh";
import { liveTopic } from "@/lib/live";
import { requireAnyRole } from "@/lib/roles";
import { formatPostTime } from "@/lib/community";
import { sentNotices, type SentNotice } from "@/lib/parent-notices";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";

export const metadata: Metadata = { title: "Sent to Parents · Messages · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Sent to Parents: the history of messages to parents, on its own page
 * so the Message Parents page stays about sending (the history used to sit under the
 * form). Each message shows "Seen by", who hasn't seen it yet, and email delivery. Admins see
 * every message; a facilitator sees the ones they sent and the ones to their groups' parents.
 */
export default function SentToParentsPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading eyebrow="Messages" title="Sent to Parents" description="Who has read each message, and whether the emails arrived." />
      <p className="mt-4 flex flex-wrap gap-x-6">
        <Link href="/messages/parents" className={link + " inline-flex min-h-11 items-center"}>
          Message parents
        </Link>
        <Link href="/messages" className={link + " inline-flex min-h-11 items-center"}>
          Back to Messages
        </Link>
      </p>
      <Suspense fallback={<LoadingStatus />}>
        <Sent />
      </Suspense>
    </main>
  );
}

async function Sent() {
  const { profile } = await requireAnyRole(["instructor", "admin"]);
  const sent = await sentNotices(profile);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not "nothing sent"

  return (
    <>
      <p className="mt-6 text-ink">
        &ldquo;Seen&rdquo; means the parent opened their Messages page in the app after it was sent. Email delivery is shown
        separately.
      </p>
      {/* Live updates: "Seen by" and reactions update without a refresh (nothing is read out) */}
      <LiveRefresh topic={liveTopic({ parentsSent: true })} times={[]} />
      {sent.length === 0 ? (
        <p className="mt-4 text-ink">Nothing sent yet.</p>
      ) : (
        <ul className="mt-4 grid gap-4">
          {sent.map((n) => (
            <li key={n.id}>
              <SentCard notice={n} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function SentCard({ notice: n }: { notice: SentNotice }) {
  const allSeen = n.total > 0 && n.seen === n.total;
  return (
    <article aria-labelledby={`notice-${n.id}`} className="rounded-lg border border-grey/40 bg-white p-5">
      <h2 id={`notice-${n.id}`} className="font-display text-xl font-black text-ink">
        {n.title}
      </h2>
      <p className="mt-1 text-sm text-ink/80">
        To {n.to} · From {n.senderName} · {formatPostTime(n.created_at)}
      </p>
      <p className="mt-3 whitespace-pre-line text-ink">{n.body}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <span className={`rounded px-2 py-1 text-sm font-bold text-ink ${allSeen ? "bg-teal/15" : "bg-cream"}`}>
          Seen by {n.seen} of {n.total}
        </span>
        {n.email && (
          <span className="rounded bg-cream px-2 py-1 text-sm font-bold text-ink">
            Email: {n.email.delivered} delivered
            {n.email.on_the_way > 0 && `, ${n.email.on_the_way} on the way`}
            {n.email.failed > 0 && `, ${n.email.failed} failed`}
          </span>
        )}
      </div>

      {/* Reactions (Dec 10): how many of each, and who */}
      {n.reactions.length > 0 && (
        <>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-ink">
            <span className="font-bold">Reactions:</span>
            {n.reactions.map((r) => {
              const k = NOTICE_REACTIONS.find((x) => x.kind === r.kind)!;
              return (
                <span key={r.kind} className="inline-flex items-center gap-1.5 rounded border border-grey/40 bg-cream px-2 py-1 text-sm font-bold">
                  <span aria-hidden="true">{k.emoji}</span>
                  <span className="sr-only">{k.label}</span> {r.count}
                </span>
              );
            })}
          </p>
          <details className="mt-1">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink">
              Who reacted ({n.reactedBy.length})
            </summary>
            <ul className="mt-1 grid gap-1 pl-1 text-ink">
              {n.reactedBy.map((p) => {
                const k = NOTICE_REACTIONS.find((x) => x.kind === p.kind)!;
                return (
                  <li key={p.id} className="flex items-center gap-2">
                    <span aria-hidden="true">{k.emoji}</span>
                    {p.name}
                    <span className="sr-only">: {k.label}</span>
                  </li>
                );
              })}
            </ul>
          </details>
        </>
      )}

      {n.notSeen.length > 0 && (
        <details className="mt-3">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink">
            Not seen yet ({n.notSeen.length})
          </summary>
          <ul className="mt-1 list-disc pl-6 text-ink">
            {n.notSeen.map((p) => (
              <li key={p.id}>{p.name}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
