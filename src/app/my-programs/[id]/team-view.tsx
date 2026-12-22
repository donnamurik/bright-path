import Link from "next/link";
import { Check, Lightbulb, MessageSquare } from "lucide-react";
import type { GroupPage } from "@/lib/groups";
import type { ProjectSummary } from "@/lib/projects";
import { deliverableLabel, isTeamRole, teamRoleLabel } from "@/lib/project-limits";
import type { Profile } from "@/lib/roles";
import { fieldColor } from "@/lib/field-colors";
import { huddleDate } from "@/lib/huddles";
import { AvatarStack } from "@/app/home-cards";
import { PageHeading } from "@/app/page-heading";
import { PersonCard } from "@/app/person-card";
import { PlanText } from "@/app/plan-text";
import { FieldTag, Progress } from "@/app/projects/project-bits";
import { linkButton, mainButton } from "@/app/ui-styles";

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * A project team's page (the Capstone Challenge): its
 * brief (the project, with its client and what the team delivers), each student's role, the team's
 * industry mentor (who plays the client), the Capstone Challenge milestones, and the buttons to
 * the project space and the group chat. A team has no Saturdays or plan of its own.
 */
export function TeamView({
  profile,
  group,
  project,
  milestones,
  roleOf,
  today,
}: {
  profile: Profile;
  group: GroupPage;
  project: ProjectSummary | null;
  milestones: { day: string; challenge: string }[] | null;
  /** Each student's role on the team */
  roleOf: Map<string, string>;
  today: string;
}) {
  const field = project?.field ?? null;
  const myRole = profile.role === "student" ? roleOf.get(profile.id) : undefined;
  const adults = group.facilitators.length + group.mentors.length;
  const next = milestones?.find((m) => m.day >= today)?.day ?? null;
  return (
    <>
      <div className={`rounded-lg border border-grey/40 border-t-[6px] bg-white p-5 text-ink ${fieldColor(field).top}`}>
        <PageHeading eyebrow="Project Team" title={group.name} />
        {project && (
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <FieldTag field={project.field} />
            {project.deliverable && (
              <span className="rounded border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em]">
                {deliverableLabel(project.deliverable)}
              </span>
            )}
            {project.client && (
              <span className="font-bold">
                Client: <span className="font-normal">{project.client}</span>
              </span>
            )}
          </p>
        )}
        {group.students.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <AvatarStack people={group.students.slice(0, 6)} size="sm" />
            <p className="text-sm font-bold">
              {group.students.length === 1 ? "1 student" : `${group.students.length} students`}
              {adults > 0 && ` with ${adults === 1 ? "1 adult" : `${adults} adults`}`}
            </p>
          </div>
        )}
        {myRole && isTeamRole(myRole) && (
          <p className="mt-3 text-lg font-bold">
            Your role: <span className="rounded border-2 border-ink px-2 py-0.5">{teamRoleLabel(myRole)}</span>
          </p>
        )}
        <p className="mt-5 flex flex-wrap items-center gap-4">
          {project && (
            <Link href={`/projects/${project.id}`} className={mainButton}>
              <Lightbulb aria-hidden="true" className="size-5" />
              Open the Project
            </Link>
          )}
          <Link href={`/messages/group/${group.id}`} className={linkButton}>
            <MessageSquare aria-hidden="true" className="size-5" />
            Open the Group Chat
          </Link>
        </p>
      </div>

      <section aria-labelledby="brief-heading" className="mt-8">
        <h2 id="brief-heading" className="font-display text-2xl font-black text-ink">
          The Brief
        </h2>
        {project ? (
          <div className="mt-3 rounded-lg border border-grey/40 bg-white p-5 text-ink">
            <p className="font-display text-xl font-black">{project.title}</p>
            {project.description ? <PlanText text={project.description} /> : <p className="mt-1">More about this brief is coming soon.</p>}
            {project.total > 0 && <Progress done={project.done} total={project.total} field={project.field} />}
          </div>
        ) : (
          <p className="mt-3 text-ink">The team&rsquo;s brief is coming soon.</p>
        )}
        {group.canEdit && (
          <p className="mt-3">
            <Link href={`/my-programs/${group.id}/project`} className={link + " inline-flex min-h-11 items-center"}>
              {project ? "Edit the brief and steps" : "Add the brief"}
            </Link>
          </p>
        )}
      </section>

      {milestones && milestones.length > 0 && (
        <section aria-labelledby="milestones-heading" className="mt-8">
          <h2 id="milestones-heading" className="font-display text-2xl font-black text-ink">
            Capstone Challenge
          </h2>
          {/* A timeline (Dec 19, option A): done ones with a teal check, the next one in red,
              the rest numbered; a progress bar on top */}
          {(() => {
            const doneCount = milestones.filter((m) => m.day < today).length;
            return (
              <>
                <div className="mt-3 max-w-md">
                  <div aria-hidden="true" className="h-2 rounded-full bg-grey/25">
                    <div className="h-2 rounded-full bg-brand" style={{ width: `${Math.round((doneCount / milestones.length) * 100)}%` }} />
                  </div>
                  <p className="mt-1 text-sm font-bold text-ink">
                    {doneCount} of {milestones.length} milestones done
                  </p>
                </div>
                <ol className="relative mt-4 ml-[1.1rem] grid gap-3 border-l-2 border-grey/40 pl-8">
                  {milestones.map((m, i) => {
                    const done = m.day < today;
                    const isNext = m.day === next;
                    return (
                      <li
                        key={m.day}
                        className={`relative rounded-lg border bg-white px-4 py-3 text-ink ${isNext ? "border-grey/40 border-l-[6px] border-l-brand" : "border-grey/40"}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute -left-[3.2rem] top-3 flex size-9 items-center justify-center rounded-full ${
                            done ? "bg-teal text-white" : isNext ? "bg-brand text-xl font-bold text-white" : "border-2 border-grey bg-white font-bold text-ink"
                          }`}
                        >
                          {done ? <Check className="size-5" /> : i + 1}
                        </span>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <time dateTime={m.day} className="font-bold">
                            {huddleDate(m.day)}
                          </time>
                          {done && <span className="rounded border-2 border-teal px-2 py-0.5 text-xs font-bold">Done</span>}
                          {/* White on red only as large bold text (brand contrast rule) */}
                          {isNext && <span className="rounded bg-brand px-2 py-0.5 text-xl font-bold text-white">Next</span>}
                        </p>
                        <p className="mt-1">{m.challenge}</p>
                      </li>
                    );
                  })}
                </ol>
              </>
            );
          })()}
        </section>
      )}

      <section aria-labelledby="team-people-heading" className="mt-8">
        <h2 id="team-people-heading" className="font-display text-2xl font-black text-ink">
          The Team
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {group.mentors.map((p) => (
            <li key={p.id}>
              <PersonCard person={p} detail="Industry mentor · plays the client" />
            </li>
          ))}
          {group.facilitators.map((p) => (
            <li key={p.id}>
              <PersonCard person={p} detail="Facilitator" />
            </li>
          ))}
          {group.students.map((p) => {
            const role = roleOf.get(p.id);
            return (
              <li key={p.id}>
                <PersonCard person={p} detail={role && isTeamRole(role) ? teamRoleLabel(role) : null} />
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
