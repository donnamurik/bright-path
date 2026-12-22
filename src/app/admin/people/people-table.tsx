"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Search } from "lucide-react";

/**
 * The People table (Dec 9, option B): search and quick filters, then one row per person
 * with their role tag, details and status tags. "Edit" opens the person's form under the row
 * (the same forms as before, so saving works the same way). Filtering happens in the browser.
 */
export type PersonRow = {
  id: string;
  name: string;
  kind: "student" | "mentor";
  /** Something needs an admin (a mentor waiting for clearance) */
  attention: boolean;
  picture: ReactNode;
  roleTag: ReactNode;
  details: string;
  status: ReactNode;
  form: ReactNode;
};

type Filter = "all" | "attention" | "student" | "mentor";

export function PeopleTable({ rows }: { rows: PersonRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // Rows with their form open stay in the list until closed, even if a save changes whether they
  // match the filter (from the code review: otherwise "Saved." disappears with the row)
  const [open, setOpen] = useState<Set<string>>(new Set());
  const attention = rows.filter((r) => r.attention).length;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        open.has(r.id) ||
        ((filter === "all" || (filter === "attention" ? r.attention : r.kind === filter)) && (!q || r.name.toLowerCase().includes(q))),
    );
  }, [rows, query, filter, open]);

  const filters: { value: Filter; label: string }[] = [
    { value: "all", label: `All (${rows.length})` },
    { value: "attention", label: `Needs attention (${attention})` },
    { value: "student", label: `Students (${rows.filter((r) => r.kind === "student").length})` },
    { value: "mentor", label: `Mentors (${rows.filter((r) => r.kind === "mentor").length})` },
  ];

  return (
    <section aria-labelledby="people-list-heading" className="mt-8">
      <h2 id="people-list-heading" className="sr-only">
        Students and mentors
      </h2>
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-60 flex-1">
          <span className="sr-only">Search people by name</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink/70" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people…"
            className="block min-h-11 w-full rounded border border-grey bg-white py-2 pl-10 pr-3 text-ink focus:outline-none focus:ring-2 focus:ring-teal"
          />
        </label>
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={
                "inline-flex min-h-11 items-center gap-2 rounded border px-3 font-bold text-ink hover:bg-cream " +
                (filter === f.value ? "border-2 border-ink bg-cream" : "border-grey/60 bg-white") +
                (f.value === "attention" && attention > 0 ? " border-l-4 border-l-brand" : "")
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <p role="status" className="sr-only">
        {shown.length === 1 ? "1 person shown" : `${shown.length} people shown`}
      </p>

      <div className="mt-4 overflow-hidden rounded-lg border border-grey/40 border-t-[6px] border-t-orchid bg-white">
        <div aria-hidden="true" className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.5fr)_auto] gap-4 border-b border-grey/40 px-4 py-3 text-sm font-bold text-ink md:grid">
          <span>Name</span>
          <span>Role</span>
          <span>Details</span>
          <span>Status</span>
          <span className="w-16" />
        </div>
        {rows.length === 0 ? (
          <p className="p-4 text-ink">No students or mentors yet.</p>
        ) : shown.length === 0 ? (
          <p className="p-4 text-ink">No one matches. Try another name or filter.</p>
        ) : (
          <ul>
            {shown.map((r) => (
              <li key={r.id} className="border-b border-grey/30 last:border-b-0">
                <details
                  className="group"
                  open={open.has(r.id)}
                  onToggle={(e) => {
                    const isOpen = e.currentTarget.open;
                    setOpen((prev) => {
                      const next = new Set(prev);
                      if (isOpen) next.add(r.id);
                      else next.delete(r.id);
                      return next;
                    });
                  }}
                >
                  <summary className="grid cursor-pointer list-none grid-cols-1 items-center gap-2 px-4 py-3 hover:bg-cream md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.5fr)_auto] md:gap-4 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 items-center gap-3">
                      {r.picture}
                      <span className="font-bold text-ink">{r.name}</span>
                    </span>
                    <span>{r.roleTag}</span>
                    <span className="text-sm text-ink">{r.details}</span>
                    <span className="flex flex-wrap gap-2">{r.status}</span>
                    <span className="inline-flex min-h-11 w-16 items-center justify-center rounded border border-ink bg-white px-3 font-bold text-ink group-open:bg-cream">
                      <span className="group-open:hidden">Edit</span>
                      <span className="hidden group-open:inline">Close</span>
                      <span className="sr-only"> {r.name}</span>
                    </span>
                  </summary>
                  <div className="border-t border-grey/30 bg-cream p-4">{r.form}</div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
