import type { Metadata } from "next";
import { mainButton } from "@/app/ui-styles";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin";
import {
  CHANNELS,
  DELIVERY_GROUPS,
  deliveryGroup,
  getDeliveryTotals,
  getMessageLog,
  MESSAGE_PAGE_SIZE,
  readMessageFilters,
  type Channel,
  type DeliveryTotals,
  type LoggedMessage,
} from "@/lib/messages";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { checkForUpdates } from "./actions";
import { messageLogLink } from "./links";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "Message Log · Bright Path" };

type SearchParams = Promise<Record<string, string | undefined>>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";
const field =
  "mt-1 block min-h-11 w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";
const button = mainButton;

/**
 * The Message Log (part 3): every text and email sent through Bird from "Send an
 * Announcement", newest first, 50 at a time, with delivery totals (delivered, on the way,
 * failed) for texts and emails. Filters are a plain form (?channel=…&status=…&from=…&to=…), so
 * they work without JavaScript; dates are local dates. "Check for Updates" asks Bird for the
 * latest statuses. Admins only: it shows email addresses and phone numbers.
 */
export default function MessageLogPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading
        eyebrow="Admin"
        title="Message Log"
        description="Every text and email sent from Send an Announcement, and whether it arrived."
      />
      <Suspense fallback={<LoadingStatus />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Log({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const filters = readMessageFilters(params);
  const [log, totals] = await Promise.all([getMessageLog(filters), getDeliveryTotals(filters)]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content
  const filtered = !!(filters.channel || filters.group || filters.from || filters.to);
  const first = (filters.page - 1) * MESSAGE_PAGE_SIZE + 1;
  // Only a real result from "Check for Updates" (a number, or "error") is shown
  const checked = params.checked && /^(\d{1,3}|error)$/.test(params.checked) ? params.checked : null;

  return (
    <>
      <p className="mt-4">
        <Link href="/admin" className={link + " inline-flex min-h-11 items-center"}>
          Back to admin home
        </Link>
      </p>

      {checked && (
        <p
          role={checked === "error" ? "alert" : "status"}
          className={"mt-4 rounded-lg border-2 bg-white p-4 font-bold text-ink " + (checked === "error" ? "border-cranberry" : "border-teal")}
        >
          {checked === "error"
            ? "Checking with Bird didn't work just now. Please try again in a minute."
            : checked === "0"
              ? "Checked with Bird. Nothing has changed."
              : `Checked with Bird. ${checked} ${checked === "1" ? "status has" : "statuses have"} changed.`}
        </p>
      )}

      <section aria-labelledby="totals-heading" className="mt-8">
        <h2 id="totals-heading" className="font-display text-2xl font-black text-ink">
          Delivery Totals
        </h2>
        <Totals totals={totals} only={filters.channel} />
        <form action={checkForUpdates} className="mt-4">
          {filters.channel && <input type="hidden" name="channel" value={filters.channel} />}
          {filters.group && <input type="hidden" name="status" value={filters.group} />}
          {filters.from && <input type="hidden" name="from" value={filters.from} />}
          {filters.to && <input type="hidden" name="to" value={filters.to} />}
          <button type="submit" className={button}>
            Check for Updates
          </button>
          <p className="mt-2 text-sm text-ink">
            Asks Bird whether the most recent messages that are still on the way have arrived.
          </p>
        </form>
      </section>

      <form
        method="get"
        action="/admin/messages"
        className="mt-8 grid gap-4 rounded-lg border border-grey/40 bg-white p-4 sm:grid-cols-2"
      >
        <label className="font-bold text-ink">
          Text or email
          <select name="channel" defaultValue={filters.channel ?? ""} className={field}>
            <option value="">Both</option>
            {CHANNELS.map((c) => (
              <option key={c.channel} value={c.channel}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="font-bold text-ink">
          Status
          <select name="status" defaultValue={filters.group ?? ""} className={field}>
            <option value="">All</option>
            {DELIVERY_GROUPS.map((g) => (
              <option key={g.group} value={g.group}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className="font-bold text-ink">
          From
          <input type="date" name="from" defaultValue={filters.from ?? ""} className={field} />
        </label>
        <label className="font-bold text-ink">
          To
          <input type="date" name="to" defaultValue={filters.to ?? ""} className={field} />
        </label>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <button type="submit" className={button}>
            Show
          </button>
          {filtered && (
            <Link href="/admin/messages" className={link + " inline-flex min-h-11 items-center"}>
              Clear filters
            </Link>
          )}
        </div>
      </form>

      <section aria-labelledby="messages-heading" className="mt-8">
        <h2 id="messages-heading" className="font-display text-2xl font-black text-ink">
          Messages
        </h2>
        {log === null ? (
          <p role="alert" className="mt-4 font-bold text-ink">
            The message log couldn&rsquo;t load right now. Please refresh the page in a minute.
          </p>
        ) : log.rows.length === 0 ? (
          <p className="mt-4 text-ink">{filtered ? "No messages match these filters." : "No messages have been sent yet."}</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-ink">
              Showing {first} to {first + log.rows.length - 1}
              {filtered && " (filtered)"}
            </p>
            <ul className="mt-3 grid gap-3">
              {log.rows.map((m) => (
                <li key={m.id}>
                  <MessageCard message={m} />
                </li>
              ))}
            </ul>
          </>
        )}

        {log && (filters.page > 1 || log.more) && (
          <nav aria-label="Pages" className="mt-6 flex flex-wrap gap-6">
            {filters.page > 1 && (
              <Link href={messageLogLink(filters, { page: filters.page - 1 })} className={link + " inline-flex min-h-11 items-center"}>
                Newer
              </Link>
            )}
            {log.more && (
              <Link href={messageLogLink(filters, { page: filters.page + 1 })} className={link + " inline-flex min-h-11 items-center"}>
                Older
              </Link>
            )}
          </nav>
        )}
      </section>
    </>
  );
}

/** Delivery totals for texts and emails, as a small table */
function Totals({ totals, only }: { totals: DeliveryTotals | null; only: Channel | null }) {
  if (!totals) {
    return (
      <p role="alert" className="mt-4 font-bold text-ink">
        The totals couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  const cell = "border-b border-grey/40 px-3 py-2 text-left";
  return (
    <table className="mt-4 w-full border-collapse text-ink">
      <caption className="sr-only">How many texts and emails were delivered, are on the way, or failed</caption>
      <thead>
        <tr>
          <th scope="col" className={cell}>
            <span className="sr-only">Kind</span>
          </th>
          {DELIVERY_GROUPS.map((g) => (
            <th key={g.group} scope="col" className={cell}>
              {g.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {/* Filtered to texts or emails: only that row, so the other doesn't read as "none sent" */}
        {CHANNELS.filter((c) => !only || c.channel === only).map((c) => (
          <tr key={c.channel}>
            <th scope="row" className={cell}>
              {c.label === "Text" ? "Texts" : "Emails"}
            </th>
            {DELIVERY_GROUPS.map((g) => (
              <td key={g.group} className={cell + (g.group === "failed" && totals[c.channel].failed > 0 ? " font-bold" : "")}>
                {totals[c.channel][g.group]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "Nov 21, 2026, 3:00 PM" in Eastern time: with the year, because the log runs across years */
function formatLogTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** One message: when, to whom, which kind, the subject, and whether it arrived */
function MessageCard({ message: m }: { message: LoggedMessage }) {
  const group = deliveryGroup(m.status);
  const label = DELIVERY_GROUPS.find((g) => g.group === group)!.label;
  return (
    <article className={"rounded-lg border bg-white p-4 text-ink " + (group === "failed" ? "border-2 border-cranberry" : "border-grey/40")}>
      <p className="text-sm">
        <time dateTime={m.created_at}>{formatLogTime(m.created_at)}</time>
        {" · "}
        {m.channel === "sms" ? "Text" : "Email"}
      </p>
      <p className="mt-1 font-bold">
        {m.name ?? "Someone"} <span className="font-normal break-all">({m.recipient})</span>
      </p>
      {m.subject && <p className="mt-1">{m.subject}</p>}
      <p className="mt-1 text-sm">
        <span className="font-bold">{label}</span>
        {group !== "delivered" && m.status && <> ({m.status.replace(/_/g, " ")})</>}
        {m.error && <>: {m.error}</>}
      </p>
    </article>
  );
}
