import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getProjects } from "@/lib/projects";
import { isProjectField, PROJECT_FIELDS } from "@/lib/project-limits";
import { requireAnyRole, mentorCleared } from "@/lib/roles";
import { TrainingNotice } from "@/app/training-notice";
import { throwIfTimedOut } from "@/lib/time-limits";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { FieldTag, Progress } from "./project-bits";
import { fieldColor } from "@/lib/field-colors";

export const metadata: Metadata = { title: "Projects · Bright Path" };

type SearchParams = Promise<{ field?: string | string[] }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Projects: the projects of this person's Bright Path groups. Each
 * group has its project; students work on their group's. Students see their group's, facilitators
 * and mentors their groups', admins all of them, with a filter by career field.
 */
export default function ProjectsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading
        eyebrow="Bright Path"
        dot="orchid"
        title="Projects"
        description="What each group is working on, its steps, and feedback from mentors and facilitators."
      />
      <Suspense fallback={<LoadingStatus />}>
        <Projects searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Projects({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "instructor", "mentor", "admin"]);
  if (!mentorCleared(profile)) return <TrainingNotice />; // training first
  const projects = await getProjects(profile);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not "no projects"
  const { field: asked } = await searchParams;
  const field = typeof asked === "string" && isProjectField(asked) ? asked : null;

  if (projects === null) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        Projects couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  if (projects.length === 0) {
    return (
      <p className="mt-8 text-ink">
        {profile.role === "student"
          ? "Your group’s project is coming soon. Your facilitator or mentor will add it."
          : "No projects yet. Add a group’s project from its page in My Groups."}
      </p>
    );
  }

  const fields = PROJECT_FIELDS.filter((f) => projects.some((p) => p.field === f.value));
  const shown = field ? projects.filter((p) => p.field === field) : projects;

  return (
    <>
      {fields.length > 1 && (
        <nav aria-label="Filter by career field" className="mt-6">
          <ul className="flex flex-wrap gap-x-6">
            <li>
              <FilterLink href="/projects" current={!field} label="All fields" />
            </li>
            {fields.map((f) => (
              <li key={f.value}>
                <FilterLink href={`/projects?field=${f.value}`} current={field === f.value} label={f.label} />
              </li>
            ))}
          </ul>
        </nav>
      )}

      {shown.length === 0 ? (
        <p className="mt-8 text-ink">No projects in this field yet.</p>
      ) : (
        <ul className="mt-8 grid gap-4">
          {shown.map((p) => (
            <li key={p.id} className={`rounded-lg border border-t-8 border-grey/40 bg-white p-5 ${fieldColor(p.field).top}`}>
              <FieldTag field={p.field} />
              <h2 className="mt-2 font-display text-xl font-black text-ink">
                <Link href={`/projects/${p.id}`} className="py-2.5 underline decoration-brand decoration-2 underline-offset-4">
                  {p.title}
                </Link>
              </h2>
              <p className="mt-1 text-sm text-ink">{p.groupName}</p>
              {p.description && <p className="mt-2 line-clamp-3 text-ink">{p.description}</p>}
              <Progress done={p.done} total={p.total} field={p.field} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function FilterLink({ href, current, label }: { href: string; current: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={current ? "inline-flex min-h-11 items-center font-bold text-ink" : link + " inline-flex min-h-11 items-center"}
    >
      {label}
    </Link>
  );
}
