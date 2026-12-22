import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ShieldAlert } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { formatPostTime } from "@/lib/community";
import { REPORT_REASONS } from "@/lib/community-rules";
import {
  getGroupAlerts,
  getHeldItems,
  getHiddenItems,
  getOpenReports,
  getReviewCounts,
  people,
  type BlockSummary,
  type HeldCategory,
  type HeldItem,
  type OpenReport,
  type Person,
  type ReviewPhoto,
} from "@/lib/review";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { AdminControls, DismissReportButton } from "@/app/community/moderation-controls";
import { personLabel, shorten } from "@/app/admin/action-line";
import { canBeSuspended, formatEnd, SUSPENDED_NOW } from "@/lib/consequences";
import { getActiveSuspensions, getStandings, type Standing } from "@/lib/standing";
import { LiftButton, StandingControls } from "./standing-controls";
import { GroupAlertButton } from "./group-alert-button";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "Review · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * The admin's Review tab, the one place staff review flagged things:
 *  - Being checked: posts and comments held by automatic moderation, safety signals first,
 *    then the ones waiting longest, with how long each has waited. Comments show their post
 *    and the comments before them. Staff Allow, Hide or Remove.
 *  - Open reports ("worried someone isn't safe" first)
 *  - Hidden by staff. Admin actions are on their own page, the audit log (/admin/audit-log), linked
 *    at the bottom (less busy, like the Message Log)
 * Each item shows the writer's blocks, if any. Every action is recorded.
 * Each item shows the writer's history, and a student can be suspended from it; "Suspended now" lists every suspension in effect, with "Lift suspension".
 */
export default function ReviewPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Review />
      </Suspense>
    </main>
  );
}

async function Review() {
  await requireAdmin();
  const [held, groupAlerts, reports, hidden, counts, suspensions] = await Promise.all([
    getHeldItems(),
    getGroupAlerts(),
    getOpenReports(),
    getHiddenItems(),
    getReviewCounts(), // the same total as the badge, so the heading never says fewer than are waiting
    getActiveSuspensions(),
  ]);
  // Writers' history and suspensions: on each item, and "Suspended now"
  const [standings, suspendedNames] = await Promise.all([
    // Students only: adults are handled by staff directly
    getStandings([
      ...(held ?? []).filter((h) => h.author && canBeSuspended(h.author.role)).map((h) => h.authorId),
      ...reports.filter((r) => r.author && canBeSuspended(r.author.role)).map((r) => r.authorId),
    ]),
    people((suspensions ?? []).map((x) => x.personId)),
  ]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content
  // The list shows every safety item and the oldest 100 others of each kind
  const heldTotal = held === null ? 0 : Math.max(counts.held, held.length);
  const heldHeading =
    held === null
      ? "Being Checked"
      : heldTotal > held.length
        ? `Being Checked (Showing ${held.length} of ${heldTotal})`
        : `Being Checked (${held.length})`;

  return (
    <>
      <PageHeading
        eyebrow="Admin"
        title="Review"
        description="Posts and comments being checked, reports from the community, and what staff have hidden. Every action is recorded."
      />

      {/* Count tiles: safety first, each a link to where those items are. They add up to
          the menu's Review number; if the counts couldn't load, they say so instead of showing 0 */}
      {counts.failed && (
        <p role="alert" className="mt-8 font-bold text-ink">
          Some counts couldn&rsquo;t load right now, so more may be waiting, including safety items. Please check each section
          below, or refresh the page in a minute.
        </p>
      )}
      <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-5">
        {[
          {
            n: counts.safety,
            label: "About someone's safety",
            edge: "border-t-brand",
            href: counts.heldSafety > 0 ? "#being-checked" : counts.reportsSafety > 0 ? "#reports" : counts.groupAlertsSafety > 0 ? "#group-plan-alerts" : "#being-checked",
          },
          { n: counts.held - counts.heldSafety, label: "Being checked", edge: "border-t-orchid", href: "#being-checked" },
          { n: counts.reports - counts.reportsSafety, label: "Reports", edge: "border-t-ink", href: "#reports" },
          { n: counts.groupAlerts - counts.groupAlertsSafety, label: "Plan and chat alerts", edge: "border-t-teal", href: "#group-plan-alerts" },
          { n: hidden.length, label: "Hidden by staff", edge: "border-t-ink", href: "#hidden" },
        ].map((t) => (
          <li key={t.label}>
            <a href={t.href} className={`block h-full rounded-lg border border-grey/40 border-t-4 ${t.edge} bg-white px-4 py-3 text-ink hover:bg-cream`}>
              <span className="block font-display text-3xl font-black">{counts.failed && t.href !== "#hidden" ? "?" : Math.max(0, t.n)}</span>
              <span className="text-sm underline decoration-brand decoration-2 underline-offset-4">{t.label}</span>
            </a>
          </li>
        ))}
      </ul>

      <nav aria-label="Review sections" className="mt-6 border-b-2 border-grey/40">
        <ul className="-mb-0.5 flex flex-wrap gap-1">
          {[
            { href: "#being-checked", label: "Being Checked" },
            { href: "#group-plan-alerts", label: "Plan and Chat Alerts" },
            { href: "#reports", label: "Reports" },
            { href: "#suspended", label: "Suspended Now" },
            { href: "#hidden", label: "Hidden" },
            { href: "/admin/audit-log", label: "Audit Log" },
          ].map((s) => (
            <li key={s.href}>
              <a href={s.href} className="inline-flex min-h-11 items-center border-b-4 border-transparent px-3 font-bold text-ink hover:border-brand">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section id="being-checked" aria-labelledby="held-heading" className="mt-10 scroll-mt-24">
        <h2 id="held-heading" className="font-display text-2xl font-black text-ink">
          {heldHeading}
        </h2>
        {held === null ? (
          // Never "nothing is waiting" when we simply couldn't look: safety items may be waiting
          <p role="alert" className="mt-4 font-bold text-ink">
            Posts and comments being checked couldn&rsquo;t load right now, so some may be waiting, including safety
            items. Please refresh the page in a minute.
          </p>
        ) : held.length === 0 ? (
          <p className="mt-4 text-ink">Nothing is waiting to be checked.</p>
        ) : (
          <>
            <p className="mt-2 text-ink">
              Automatic moderation held these, so only their writers can see them. Allow publishes it; Hide and Remove
              don&rsquo;t.
            </p>
            {heldTotal > held.length && (
              <p className="mt-2 font-bold text-ink">
                {heldTotal - held.length} more are waiting. This list shows every safety item and the ones waiting
                longest; the rest appear here as these are dealt with.
              </p>
            )}
            <ul className="mt-4 grid gap-4">
              {held.map((h) => (
                <li key={h.id}>
                  <HeldCard item={h} standing={standings.get(h.authorId) ?? null} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section id="group-plan-alerts" aria-labelledby="group-alerts-heading" className="mt-12 scroll-mt-24">
        <h2 id="group-alerts-heading" className="font-display text-2xl font-black text-ink">
          {groupAlerts === null ? "Plan, Private Text and Chat Alerts" : `Plan, Private Text and Chat Alerts (${groupAlerts.length})`}
        </h2>
        {groupAlerts === null ? (
          <p role="alert" className="mt-4 font-bold text-ink">
            These alerts couldn&rsquo;t load right now, so some may be waiting, including safety items. Please refresh the
            page in a minute.
          </p>
        ) : groupAlerts.length === 0 ? (
          <p className="mt-4 text-ink">No plan, private text or chat alerts.</p>
        ) : (
          <>
            <p className="mt-2 text-ink">
              Group plans and notes: a facilitator or mentor wrote it, and the automatic check held it, so it wasn&rsquo;t
              saved. Private text: a student wrote it in their own My Path, where only they can see it, and it had a safety signal.
              Chats: someone wrote it in a group chat or a one-on-one conversation, and the automatic check stopped it, so
              it wasn&rsquo;t sent. Please follow up, then mark it as reviewed.
            </p>
            <ul className="mt-4 grid gap-4">
              {groupAlerts.map((a) => (
                <li key={a.id}>
                  <article
                    aria-labelledby={`group-alert-${a.id}`}
                    className={"rounded-lg border border-l-8 bg-white p-4 " + (a.category === "safety" ? "border-2 border-l-8 border-brand" : `border-grey/40 ${HELD_STRIPE[a.category]}`)}
                  >
                    <h3 id={`group-alert-${a.id}`} className="flex items-center gap-2 font-bold text-ink">
                      {a.category === "safety" && <ShieldAlert aria-hidden="true" className="size-5 text-brand" />}
                      {HELD_WHY[a.category].title}
                    </h3>
                    <p className="mt-1 text-sm text-ink">
                      Written by {personLabel(a.author)}
                      {a.private ? (
                        <> in their private My Path</>
                      ) : a.direct ? (
                        <> in a one-on-one conversation</>
                      ) : a.chat ? (
                        <> in {a.group ? `the ${a.group}` : "a"} group chat</>
                      ) : (
                        a.group && <> for {a.group}</>
                      )}
                      , on <time dateTime={a.createdAt}>{formatPostTime(a.createdAt)}</time>.{" "}
                      <span className="font-bold">{waiting(a.waitingMinutes)}.</span>
                    </p>
                    <blockquote className="mt-3 whitespace-pre-line border-l-4 border-grey/60 pl-3 text-ink">{a.text}</blockquote>
                    <div className="mt-3">
                      <GroupAlertButton checkId={a.id} />
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section id="reports" aria-labelledby="reports-heading" className="mt-12 scroll-mt-24">
        <h2 id="reports-heading" className="font-display text-2xl font-black text-ink">
          Open Reports ({reports.length})
        </h2>
        {reports.length === 0 ? (
          <p className="mt-4 text-ink">No open reports.</p>
        ) : (
          <ul className="mt-4 grid gap-4">
            {reports.map((r) => (
              <li key={r.id}>
                <ReportCard report={r} standing={r.authorId ? (standings.get(r.authorId) ?? null) : null} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="suspended" aria-labelledby="suspended-heading" className="mt-12 scroll-mt-24">
        <h2 id="suspended-heading" className="font-display text-2xl font-black text-ink">
          {suspensions === null ? SUSPENDED_NOW : `${SUSPENDED_NOW} (${suspensions.length})`}
        </h2>
        {suspensions === null ? (
          <p role="alert" className="mt-4 font-bold text-ink">
            Suspensions couldn&rsquo;t load right now. Please refresh the page in a minute.
          </p>
        ) : suspensions.length === 0 ? (
          <p className="mt-4 text-ink">Nobody is suspended.</p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {suspensions.map((x) => {
              const who = suspendedNames.get(x.personId) ?? null;
              return (
                <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-grey/40 bg-white p-4">
                  <p className="min-w-0 flex-1 text-ink">
                    <span className="font-bold">{personLabel(who)}</span>: posting paused until{" "}
                    <time dateTime={x.endsAt}>{formatEnd(x.endsAt)}</time>
                  </p>
                  <LiftButton suspensionId={x.id} name={who?.name ?? "this student"} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section id="hidden" aria-labelledby="hidden-heading" className="mt-12 scroll-mt-24">
        <h2 id="hidden-heading" className="font-display text-2xl font-black text-ink">
          Hidden by Staff ({hidden.length})
        </h2>
        {hidden.length === 0 ? (
          <p className="mt-4 text-ink">Nothing is hidden.</p>
        ) : (
          <ul className="mt-4 grid gap-4">
            {hidden.map((h) => (
              <li key={h.id} className="rounded-lg border border-l-8 border-grey/40 border-l-ink bg-white p-4">
                <p className="text-sm text-ink">
                  <span className="font-bold">{h.kind === "post" ? "Post" : "Comment"}</span>
                  {" by "}
                  {personLabel(h.author)}
                  {" · "}
                  <time dateTime={h.created_at}>{formatPostTime(h.created_at)}</time>
                </p>
                <p className="mt-2 whitespace-pre-line text-ink">{h.body}</p>
                <Photo photo={h.photo} />
                <AdminControls kind={h.kind} id={h.id} status="hidden" />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* The admin actions are on their own page, like the Message Log */}
      <p className="mt-12">
        <Link href="/admin/audit-log" className={link + " inline-flex min-h-11 items-center"}>
          See every admin action in the audit log
        </Link>
      </p>
    </>
  );
}

/**
 * Why automatic moderation held it, for staff: a short heading (title case, house writing rules)
 * and, where useful, a line under it.
 */
const HELD_WHY: Record<HeldCategory, { title: string; detail?: string }> = {
  // Doesn't say an email went out: if sending failed, staff must still treat it as urgent
  safety: { title: "Possible Safety Concern", detail: "Self-harm or danger. Please look at this first." },
  unkind: { title: "Might Be Unkind or Bullying" },
  pattern: { title: "Held for a Pattern", detail: "Across several messages from the same person." },
  contact: { title: "Might Share Contact Details" },
  language: { title: "Might Have Inappropriate Language" },
  check: { title: "Automatic Check Couldn't Finish", detail: "Claude didn't answer or declined to review it, so a person decides." },
  ok: { title: "Held for a Check" },
  // Students' photos: a person checks every one, because photos are never sent to Claude
  photo: { title: "Photo Waiting for Approval", detail: "Check that the photo follows the photo rules before others see it." },
};

/** Each reason's color stripe on its card. Safety has its own red outline. */
const HELD_STRIPE: Record<HeldCategory, string> = {
  safety: "border-l-brand",
  photo: "border-l-magenta",
  unkind: "border-l-ink",
  pattern: "border-l-orchid",
  contact: "border-l-teal",
  language: "border-l-orchid",
  check: "border-l-grey",
  ok: "border-l-grey",
};

/** "Waiting 3 hours": how long since it was held or reported */
function waiting(minutes: number): string {
  if (minutes < 1) return "Waiting less than a minute";
  if (minutes < 60) return `Waiting ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `Waiting ${hours} ${hours === 1 ? "hour" : "hours"}`;
  return `Waiting ${Math.floor(hours / 24)} days`;
}

/** A post's photo, so admins can check it. A temporary private link (src/lib/photos.ts), so not next/image. */
function Photo({ photo }: { photo: ReviewPhoto }) {
  if (!photo) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={photo.url} alt={photo.alt} loading="lazy" className="mt-3 max-h-80 w-auto max-w-full rounded" />;
}

/** "Maya R. has blocked: … Blocked by: …", so staff see the whole picture */
function Blocks({ who, blocks }: { who: Person; blocks: BlockSummary | null }) {
  if (!blocks) return null;
  const name = who?.name ?? "This person";
  return (
    <p className="mt-2 text-sm text-ink">
      <span className="font-bold">Blocks:</span>{" "}
      {blocks.blocked.length > 0 && <>{name} has blocked {blocks.blocked.join(", ")}. </>}
      {blocks.blockedBy.length > 0 && <>{name} is blocked by {blocks.blockedBy.join(", ")}.</>}
    </p>
  );
}

/**
 * A student's history, so admins can see a pattern before deciding on a suspension:
 * "History: 3 posts or comments flagged by automatic checks and 1 reported (counting
 * this one where it applies). Posting paused until …". Nothing is shown when there's nothing.
 */
function StandingLine({ standing }: { standing: Standing | null }) {
  if (!standing) return null;
  const count = (n: number, what: string) => `${n} ${n === 1 ? "post or comment" : "posts and comments"} ${what}`;
  const parts = [
    standing.flagged > 0 && count(standing.flagged, "flagged by automatic checks"),
    standing.reported > 0 && count(standing.reported, "reported"),
  ].filter(Boolean);
  return (
    <p className="mt-2 text-sm text-ink">
      {parts.length > 0 && (
        <>
          <span className="font-bold">History:</span> {parts.join("; ")} (counting this one where it applies).
        </>
      )}
      {standing.pausedUntil && (
        <>
          {parts.length > 0 && " "}
          <span className="font-bold">Posting paused</span> until {formatEnd(standing.pausedUntil)}.
        </>
      )}
    </p>
  );
}

function HeldCard({ item: h, standing }: { item: HeldItem; standing: Standing | null }) {
  const safety = h.category === "safety";
  const why = HELD_WHY[h.category];
  const stripe = HELD_STRIPE[h.category];
  return (
    <article
      aria-labelledby={`held-${h.id}`}
      // The line under the heading ("Please look at this first") is read with it
      aria-describedby={why.detail ? `held-why-${h.id}` : undefined}
      className={"rounded-lg border border-l-8 bg-white p-4 " + (safety ? "border-2 border-l-8 border-brand" : `border-grey/40 ${stripe}`)}
    >
      <h3 id={`held-${h.id}`} className="flex items-center gap-2 font-bold text-ink">
        {safety && <ShieldAlert aria-hidden="true" className="size-5 text-brand" />}
        {why.title}
      </h3>
      {why.detail && (
        <p id={`held-why-${h.id}`} className="mt-1 text-sm font-bold text-ink">
          {why.detail}
        </p>
      )}
      <p className="mt-1 text-sm text-ink">
        A {h.kind} by {personLabel(h.author)}, held on <time dateTime={h.heldAt}>{formatPostTime(h.heldAt)}</time>.{" "}
        <span className="font-bold">{waiting(h.waitingMinutes)}.</span>
      </p>

      {h.context && (
        <div className="mt-3 rounded bg-cream p-3 text-sm text-ink">
          <p className="font-bold">On a post by {personLabel(h.context.post.author)}:</p>
          <p className="mt-1 whitespace-pre-line">{shorten(h.context.post.body)}</p>
          {h.context.before.length > 0 && (
            <>
              <p className="mt-2 font-bold">The comments just before it:</p>
              <ul className="mt-1 grid gap-1">
                {h.context.before.map((c, i) => (
                  <li key={i}>
                    {personLabel(c.author)}: {shorten(c.body)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <p className="mt-3 text-sm font-bold text-ink">The {h.kind} being checked:</p>
      <blockquote className="mt-1 whitespace-pre-line border-l-4 border-grey/60 pl-3 text-ink">{h.body}</blockquote>
      <Photo photo={h.photo} />
      {/* A student's photo held for its words: the photo still needs its own check before Allow */}
      {h.photo && h.author?.role === "student" && h.category !== "photo" && (
        <p className="mt-2 text-sm font-bold text-ink">This student&rsquo;s photo needs checking too: does it follow the photo rules?</p>
      )}
      <Blocks who={h.author} blocks={h.authorBlocks} />
      <StandingLine standing={standing} />
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <AdminControls kind={h.kind} id={h.id} status="held" />
        {h.author && canBeSuspended(h.author.role) && (
          <StandingControls personId={h.authorId} name={h.author.name} checkId={h.checkId} />
        )}
      </div>
    </article>
  );
}

function ReportCard({ report: r, standing }: { report: OpenReport; standing: Standing | null }) {
  const reason = REPORT_REASONS.find((x) => x.reason === r.reason)?.title ?? r.reason;
  const safety = r.reason === "safety";
  const stripe = r.reason === "unkind" ? "border-l-ink" : r.reason === "personal" ? "border-l-teal" : "border-l-grey";
  return (
    <article
      aria-labelledby={`report-${r.id}`}
      className={"rounded-lg border border-l-8 bg-white p-4 " + (safety ? "border-2 border-l-8 border-brand" : `border-grey/40 ${stripe}`)}
    >
      <h3 id={`report-${r.id}`} className="flex items-center gap-2 font-bold text-ink">
        {safety && <ShieldAlert aria-hidden="true" className="size-5 text-brand" />}
        {reason}
      </h3>
      <p className="mt-1 text-sm text-ink">
        A {r.kind} by {personLabel(r.author)}, reported by {personLabel(r.reporter)} on{" "}
        <time dateTime={r.created_at}>{formatPostTime(r.created_at)}</time>.{" "}
        <span className="font-bold">{waiting(r.waitingMinutes)}.</span>
      </p>
      {r.currentText !== null && <p className="mt-3 text-sm font-bold text-ink">When it was reported:</p>}
      <blockquote className="mt-3 whitespace-pre-line border-l-4 border-grey/60 pl-3 text-ink">{r.reportedText}</blockquote>
      {r.currentText !== null && (
        <>
          <p className="mt-3 text-sm font-bold text-ink">Changed since, it now says:</p>
          <blockquote className="mt-2 whitespace-pre-line border-l-4 border-grey/60 pl-3 text-ink">{r.currentText}</blockquote>
        </>
      )}
      <Photo photo={r.photo} />
      {r.itemStatus === null && <p className="mt-2 text-sm font-bold text-ink">This {r.kind} has been removed.</p>}
      {r.itemStatus === "hidden" && <p className="mt-2 text-sm font-bold text-ink">This {r.kind} is hidden.</p>}
      {r.itemStatus === "held" && (
        <p className="mt-2 text-sm font-bold text-ink">This {r.kind} is also being checked (see Being Checked above).</p>
      )}
      {r.alsoBlocked && (
        <p className="mt-2 text-sm text-ink">
          <span className="font-bold">The student who reported this also blocked the writer.</span>{" "}
          {r.stillBlocked
            ? "They no longer see each other’s posts and comments."
            : "The reporter has since unblocked them."}{" "}
          A facilitator may want to check in with both of them.
        </p>
      )}
      {r.note && (
        <p className="mt-2 text-sm text-ink">
          <span className="font-bold">Note from the reporter:</span> {r.note}
        </p>
      )}
      <Blocks who={r.author} blocks={r.authorBlocks} />
      <Blocks who={r.reporter} blocks={r.reporterBlocks} />
      <StandingLine standing={standing} />
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        {r.postLink && (
          <Link href={r.postLink} className={link + " inline-flex min-h-11 items-center text-sm"}>
            See it in Community
          </Link>
        )}
        {/* A chat message is removed from its chat, where staff see the conversation around it */}
        {r.chatLink && (
          <Link href={r.chatLink} className={link + " inline-flex min-h-11 items-center text-sm"}>
            {r.direct ? "See it in the conversation" : "See it in the group chat"}
          </Link>
        )}
        {r.kind !== "message" && r.itemId && r.itemStatus && <AdminControls kind={r.kind} id={r.itemId} status={r.itemStatus} />}
        <DismissReportButton reportId={r.id} />
        {r.authorId && r.author && canBeSuspended(r.author.role) && (
          <StandingControls personId={r.authorId} name={r.author.name} reportId={r.id} />
        )}
      </div>
    </article>
  );
}
