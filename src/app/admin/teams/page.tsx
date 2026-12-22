import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { supabase as adminDb } from "@/lib/clients";
import { cards, groupAdults } from "@/lib/groups";
import { teamBriefs } from "@/lib/projects";
import { isTeamRole, teamRoleLabel } from "@/lib/project-limits";
import { requireRole } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { HelpNote } from "@/app/help-note";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { PersonPicture } from "@/app/person-picture";
import { AddTeamAdultForm, AddTeamStudentForm, NewTeamForm, RemoveTeamAdultButton, RenameTeamForm, TeamStudentRow } from "./forms";

export const metadata: Metadata = { title: "Project Teams · Admin · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Project Teams (admins only, the Capstone Challenge): students
 * rank the briefs from any career field and staff form teams around them, usually 3 to 4 students
 * with mixed grades, but any size. Each team has its industry mentor (who plays the client), its
 * students with their roles (Project Manager, Researcher, Builder, Client Lead) and its brief (the
 * team's project). Each team gets a group chat and a project space.
 */
export default function TeamsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12">
      <PageHeading
        eyebrow="Admin"
        title="Project Teams"
        description="The Capstone Challenge teams: each one's students and their roles, its industry mentor and its brief."
      />
      <Suspense fallback={<LoadingStatus />}>
        <Teams />
      </Suspense>
    </main>
  );
}

async function Teams() {
  const { profile } = await requireRole("admin");
  const [teamsRes, studentsRes, adultsRes] = await Promise.all([
    adminDb.from("classes").select("id, name").eq("kind", "team").order("name"),
    adminDb.from("profiles").select("id").eq("role", "student"),
    adminDb.from("profiles").select("id, role, training_complete").in("role", ["mentor", "instructor"]),
  ]);
  throwIfTimedOut();
  if (teamsRes.error || studentsRes.error || adultsRes.error) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        The project teams couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  const teams = (teamsRes.data ?? []).map((t) => ({ id: t.id as string, name: t.name as string }));
  const teamIds = teams.map((t) => t.id);
  const [members, adults, briefs] = await Promise.all([
    teamIds.length ? adminDb.from("enrollments").select("class_id, student_id, team_role").in("class_id", teamIds) : Promise.resolve({ data: [], error: null }),
    groupAdults(teamIds),
    teamBriefs(teamIds).catch(() => new Map()),
  ]);
  if (members.error) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        The project teams couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  const studentIds = (studentsRes.data ?? []).map((g) => g.id as string);
  // Mentors only once cleared (they see no students before that); facilitators always
  const adultIds = (adultsRes.data ?? []).filter((a) => a.role === "instructor" || a.training_complete).map((a) => a.id as string);
  const names = await cards(profile, [...studentIds, ...adultIds]);
  const nameOf = (id: string) => names.get(id)?.name ?? "Someone";
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const onATeam = new Set((members.data ?? []).map((m) => m.student_id as string));
  const free = studentIds.filter((id) => !onATeam.has(id) && names.has(id)).map((id) => ({ id, name: nameOf(id) })).sort(byName);

  return (
    <>
      <HelpNote className="mt-6">
        Teams are usually 3 to 4 students from any career field and grade, but they can be any size. Each team gets its own group chat
        (staff can always read it) and project space, and shows on its students&rsquo; and mentor&rsquo;s My Groups page. Add the brief
        (client, career field, what the team delivers and its steps) from the team&rsquo;s page. A step that starts with a role, like
        &ldquo;Builder: Make the first version,&rdquo; is for that role.
      </HelpNote>

      <section aria-labelledby="new-team-heading" className="mt-8">
        <h2 id="new-team-heading" className="font-display text-2xl font-black text-ink">
          Make a Team
        </h2>
        <NewTeamForm />
      </section>

      <section aria-labelledby="teams-heading" className="mt-10">
        <h2 id="teams-heading" className="font-display text-2xl font-black text-ink">
          Project Teams ({teams.length})
        </h2>
        {teams.length === 0 ? (
          <p className="mt-3 text-ink">No project teams yet.</p>
        ) : (
          <ul className="mt-4 grid gap-5">
            {teams.map((t) => {
              const students = (members.data ?? [])
                .filter((m) => m.class_id === t.id)
                .map((m) => ({ id: m.student_id as string, role: (m.team_role as string | null) ?? null }))
                .sort((a, b) => nameOf(a.id).localeCompare(nameOf(b.id)));
              const teamAdults = [
                ...(adults.mentors.get(t.id) ?? []).map((id) => ({ id, label: "Industry mentor" })),
                ...(adults.facilitators.get(t.id) ?? []).map((id) => ({ id, label: "Facilitator" })),
              ];
              const addable = adultIds
                .filter((id) => !teamAdults.some((a) => a.id === id) && names.has(id))
                .map((id) => ({ id, name: nameOf(id) }))
                .sort(byName);
              const brief = briefs.get(t.id);
              return (
                <li key={t.id} className="rounded-lg border border-grey/40 border-t-[6px] border-t-brand bg-white p-5 text-ink">
                  <h3 className="font-display text-xl font-black">
                    <Link href={`/my-programs/${t.id}`} className="py-2.5 underline decoration-brand decoration-2 underline-offset-4">
                      {t.name}
                    </Link>
                  </h3>
                  <p className="mt-1">
                    {students.length} {students.length === 1 ? "student" : "students"} ·{" "}
                    {brief ? (
                      <>
                        Brief: {brief.title}
                        {brief.client ? ` · ${brief.client}` : ""}
                      </>
                    ) : (
                      <Link href={`/my-programs/${t.id}/project`} className={link}>
                        Add the brief
                      </Link>
                    )}{" "}
                    ·{" "}
                    <Link href={`/messages/group/${t.id}`} className={link}>
                      Group chat
                    </Link>
                  </p>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <RenameTeamForm team={t.id} name={t.name} />
                    <AddTeamAdultForm team={t.id} teamName={t.name} people={addable} />
                    <AddTeamStudentForm team={t.id} teamName={t.name} students={free} />
                  </div>
                  {teamAdults.length > 0 && (
                    <ul aria-label={`Adults on ${t.name}`} className="mt-4 grid gap-2">
                      {teamAdults.map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-grey/30 p-2">
                          <span className="flex items-center gap-3">
                            {names.get(a.id) && <PersonPicture person={names.get(a.id)!} size="sm" />}
                            <span>
                              <span className="font-bold">{nameOf(a.id)}</span> · {a.label}
                            </span>
                          </span>
                          <RemoveTeamAdultButton team={t.id} person={a.id} name={nameOf(a.id)} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {students.length > 0 && (
                    <ul aria-label={`Students on ${t.name}`} className="mt-4 grid gap-2">
                      {students.map((g) => (
                        <li key={g.id} className="grid gap-2 rounded border border-grey/30 p-2">
                          <span className="flex items-center gap-3">
                            {names.get(g.id) && <PersonPicture person={names.get(g.id)!} size="sm" />}
                            <span className="font-bold">
                              {nameOf(g.id)}
                              {g.role && isTeamRole(g.role) && <span className="ml-2 rounded border border-ink px-2 py-0.5 text-sm">{teamRoleLabel(g.role)}</span>}
                            </span>
                          </span>
                          <TeamStudentRow team={t.id} student={g.id} name={nameOf(g.id)} role={g.role} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
