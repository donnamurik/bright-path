import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getMyStudents, type StudentRow } from "@/lib/my-students";
import { requireAnyRole } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { STAGES } from "@/lib/my-path-data";
import { careerFieldLabel, CAREER_FIELDS } from "@/lib/profile-fields";
import { fieldColor } from "@/lib/field-colors";
import { personTag, TIER_LABEL } from "@/lib/people-labels";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { PersonPicture } from "@/app/person-picture";
import { FilterLink } from "@/app/filter-link";

export const metadata: Metadata = { title: "My Students · Bright Path" };

type SearchParams = Promise<{ field?: string | string[] }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * My Students (Dec 10 and 12): for facilitators, the students in the
 * groups they lead; for admins, every student (the interests report). Each student's picture, name,
 * tags, group and project, and what staff always see of their My Path, for mentor matching: their
 * stage, first and second career choice and Career Wheel interests. Filter by first career
 * choice. Their roadmap, values, mission and portfolio are on their profile only if they share them.
 * Facilitators and admins only (anyone else is sent home by requireAnyRole).
 */
export default function MyStudentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-12">
      <PageHeading eyebrow="Bright Path" title="My Students" />
      <p className="mt-3 max-w-3xl text-ink">
        Each student&rsquo;s stage, career choices and interests, to match them with a mentor in their field. Their roadmap, values,
        mission and portfolio are on their profile if they choose to share them.
      </p>
      <Suspense fallback={<LoadingStatus />}>
        <Students searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Students({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["instructor", "admin"]);
  const students = await getMyStudents(profile).catch(() => null);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not "no students"
  if (students === null) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        My Students couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  if (students.length === 0) {
    return <p className="mt-8 text-ink">{profile.role === "admin" ? "No students in Bright Path yet." : "No students in your groups yet."}</p>;
  }

  const { field: asked } = await searchParams;
  const fields = CAREER_FIELDS.filter((f) => f.value !== "not_sure");
  const field = typeof asked === "string" && (asked === "none" || fields.some((f) => f.value === asked)) ? asked : null;
  const count = (value: string | null) => students.filter((s) => s.firstChoice === value).length;
  const shown = field === null ? students : students.filter((s) => (field === "none" ? !s.firstChoice : s.firstChoice === field));

  return (
    <>
      <nav aria-label="Filter by first career choice" className="mt-6">
        <ul className="flex flex-wrap gap-x-6">
          <FilterLink href="/my-students" current={field === null} label={`All (${students.length})`} />
          {fields.map((f) => (
            <FilterLink key={f.value}
                href={`/my-students?field=${f.value}`}
                current={field === f.value}
                label={`${f.label} (${count(f.value)})`}
                dot={fieldColor(f.value).dot}
              />
          ))}
          <FilterLink href="/my-students?field=none" current={field === "none"} label={`Not chosen yet (${count(null)})`} />
        </ul>
      </nav>

      {shown.length === 0 ? (
        <p className="mt-8 text-ink">No students with this first choice yet.</p>
      ) : (
        <ul className="mt-8 grid gap-4">
          {shown.map((s) => (
            <li key={s.person.id}>
              <StudentCard student={s} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function StudentCard({ student: s }: { student: StudentRow }) {
  const stage = STAGES.find((x) => x.value === s.stage);
  const tag = personTag(s.person);
  const choices = [s.firstChoice, s.secondChoice].filter((c): c is string => !!c);
  return (
    <article
      aria-label={s.person.name}
      className={`rounded-lg border border-t-[6px] border-grey/40 bg-white p-5 text-ink ${fieldColor(s.firstChoice).top}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <PersonPicture person={s.person} size="sm" />
        <h2 className="font-display text-xl font-black">
          <Link href={`/people/${s.person.id}`} className={`${link} py-2.5`}>
            {s.person.name}
          </Link>
        </h2>
        {stage && <Chip>{stage.label}</Chip>}
        {tag && <Chip>{tag}</Chip>}
        {s.tier && <Chip>{TIER_LABEL[s.tier as keyof typeof TIER_LABEL] ?? s.tier}</Chip>}
      </div>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-bold">Career choices</dt>
          <dd>
            {choices.length === 0 ? (
              "Not chosen yet"
            ) : (
              <ul className="mt-1 flex flex-wrap gap-2">
                {choices.map((c, i) => (
                  <li key={c} className={`inline-flex items-center gap-2 rounded border-2 ${fieldColor(c).border} px-2 py-0.5 font-bold`}>
                    <span aria-hidden="true" className={`size-2.5 rounded-full ${fieldColor(c).dot}`} />
                    {i === 0 ? "1st" : "2nd"}: {careerFieldLabel(c)}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div>
          <dt className="font-bold">Group and project</dt>
          <dd>
            {s.groups.length === 0 ? "Not in a group yet" : s.groups.map((g) => g.name).join(", ")}
            {s.project && <> · {s.project}</>}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="font-bold">Interests from the Career Wheel</dt>
          <dd>{s.interests.length === 0 ? "None ticked yet" : s.interests.join(", ")}</dd>
        </div>
      </dl>
    </article>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block rounded border border-ink px-1.5 text-xs font-bold uppercase tracking-[0.14em] text-ink">{children}</span>
  );
}
