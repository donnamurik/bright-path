import type { Metadata } from "next";
import { mainButton } from "@/app/ui-styles";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin";
import { AUDIT_ACTIONS, AUDIT_PAGE_SIZE, getAuditLog, listAdmins, readAuditFilters, type AuditFilters } from "@/lib/audit-log";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { ActionLine } from "@/app/admin/action-line";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "Audit Log · Bright Path" };

type SearchParams = Promise<Record<string, string | undefined>>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";
const field =
  "mt-1 block min-h-11 w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

/**
 * The audit log: every admin action in Community, who did what and when, newest
 * first, 50 at a time. Filters are a plain form (?action=…&admin=…&from=…&to=…), so they
 * work without JavaScript. Dates are local dates. Linked from the Review tab.
 */
export default function AuditLogPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading
        eyebrow="Admin"
        title="Audit Log"
        description="Every action admins take in Community: who did what, and when. Newest first."
      />
      <Suspense fallback={<LoadingStatus />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Log({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const filters = readAuditFilters(await searchParams);
  const [{ rows, more, error }, admins] = await Promise.all([getAuditLog(filters), listAdmins()]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content
  const filtered = !!(filters.action || filters.adminId || filters.from || filters.to);
  const first = (filters.page - 1) * AUDIT_PAGE_SIZE + 1;

  return (
    <>
      <p className="mt-4">
        <Link href="/admin/review" className={link + " inline-flex min-h-11 items-center"}>
          Back to Review
        </Link>
      </p>

      <form method="get" action="/admin/audit-log" className="mt-6 grid gap-4 rounded-lg border border-grey/40 bg-white p-4 sm:grid-cols-2">
        <label className="font-bold text-ink">
          Action
          <select name="action" defaultValue={filters.action ?? ""} className={field}>
            <option value="">All actions</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a.action} value={a.action}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <label className="font-bold text-ink">
          Admin
          <select name="admin" defaultValue={filters.adminId ?? ""} className={field}>
            <option value="">All admins</option>
            {admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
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
          <button
            type="submit"
            className={mainButton}
          >
            Show
          </button>
          {filtered && (
            <Link href="/admin/audit-log" className={link + " inline-flex min-h-11 items-center"}>
              Clear filters
            </Link>
          )}
        </div>
      </form>

      <h2 className="sr-only">Actions</h2>
      {error ? (
        <p role="alert" className="mt-8 font-bold text-ink">
          The audit log couldn&rsquo;t load right now. Please refresh the page in a minute.
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-8 text-ink">{filtered ? "No actions match these filters." : "No actions yet."}</p>
      ) : (
        <>
          <p className="mt-8 text-sm text-ink">
            Showing {first} to {first + rows.length - 1}
            {filtered && " (filtered)"}
          </p>
          <ul className="mt-2 grid gap-2 text-ink">
            {rows.map((a) => (
              <li key={a.id} className="border-b border-grey/30 pb-2 text-sm">
                <ActionLine action={a} />
              </li>
            ))}
          </ul>
        </>
      )}

      {(filters.page > 1 || more) && (
        <nav aria-label="Pages" className="mt-6 flex flex-wrap gap-6">
          {filters.page > 1 && (
            <Link href={pageLink(filters, filters.page - 1)} className={link + " inline-flex min-h-11 items-center"}>
              Newer
            </Link>
          )}
          {more && (
            <Link href={pageLink(filters, filters.page + 1)} className={link + " inline-flex min-h-11 items-center"}>
              Older
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

/** The same filters, on another page */
function pageLink(f: AuditFilters, page: number): string {
  const params = new URLSearchParams();
  if (f.action) params.set("action", f.action);
  if (f.adminId) params.set("admin", f.adminId);
  if (f.from) params.set("from", f.from);
  if (f.to) params.set("to", f.to);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/audit-log?${query}` : "/admin/audit-log";
}
