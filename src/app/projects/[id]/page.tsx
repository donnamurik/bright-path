import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { MessageSquareText } from "lucide-react";
import { fieldColor } from "@/lib/field-colors";
import { formatNewsDate } from "@/lib/news";
import { getProject, type ProjectFeedback } from "@/lib/projects";
import { personTag } from "@/lib/people-labels";
import { getCurrentProfile, requireAnyRole, ROLE_LABEL } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { PlanText } from "@/app/plan-text";
import { PageTabs, pickTab } from "@/app/page-tabs";
import { PersonPicture } from "@/app/person-picture";
import { FieldTag, Progress } from "../project-bits";
import { deliverableLabel } from "@/lib/project-limits";
import { FeedbackForm, NotesForm } from "../project-forms";
import { TrackedList } from "@/app/tracked-list";
import { getTrackedSteps } from "@/lib/tracking";

export const metadata: Metadata = { title: "Project · Bright Path" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ tab?: string }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

const TABS = [
  { id: "steps", label: "Steps" },
  { id: "notes", label: "Notes and Discussion" },
  { id: "feedback", label: "Feedback" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/**
 * A group's Project Space. Design (Dec 10, options 4D and 1D): a summary
 * card (title, field, about; progress is on the Steps tab), then three tabs: Steps, Notes and
 * Discussion, and Feedback (the newest, older ones folded). Only the project: the group's
 * Saturdays, people and chat links are on the group page, not repeated here.
 * Each student ticks their own steps, and a step is completed once every student has (Dec 12, see
 * TrackedList); facilitators and admins can mark a step completed for the whole group. The group's
 * mentors, facilitators and admins also see the feedback form and "Edit the project". Everyone in the group edits the notes (decided Nov 23;
 * not a suspended student). The team talks in its group chat (Dec 17: projects belong to project teams), so
 * reporting, blocking, suspensions and the automatic check all apply there. Anyone outside the
 * group gets "not found".
 */
export default function ProjectPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <ProjectView params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProjectView({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "instructor", "mentor", "admin"]);
  const viewingAs = (await getCurrentProfile())?.viewingAs ?? null;
  const [{ id }, { tab: tabParam }] = await Promise.all([params, searchParams]);
  const tab: Tab = pickTab(tabParam, TABS);
  const project = await getProject(profile, id, { readOnly: !!viewingAs });
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not "not found"
  if (!project) notFound();

  // The steps, with each student's own ticks (Steps tab only); null if they couldn't load
  const steps = tab === "steps" ? await getTrackedSteps(profile, project.id, project.classId).catch(() => null) : null;
  throwIfTimedOut();
  const [newest, ...older] = project.feedback;

  return (
    <>
      {/* The summary card: white, with the project's field color on top */}
      <div className={`rounded-lg border border-grey/40 border-t-[6px] bg-white p-5 text-ink ${fieldColor(project.field).top}`}>
        <PageHeading eyebrow="Projects" title={project.title} />
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <FieldTag field={project.field} />
          {project.deliverable && (
            <span className="rounded border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink">{deliverableLabel(project.deliverable)}</span>
          )}
          {project.client && (
            <span className="font-bold">
              Client: <span className="font-normal">{project.client}</span>
            </span>
          )}
        </p>
        <section aria-labelledby="about-heading" className="mt-4">
          <h2 id="about-heading" className="font-bold">
            About the Project
          </h2>
          {project.description ? (
            <PlanText text={project.description} />
          ) : (
            <p className="mt-1">More about this project is coming soon.</p>
          )}
        </section>
      </div>

      <p className="mt-4 flex flex-wrap gap-x-6">
        <Link href={`/my-programs/${project.classId}`} className={link + " inline-flex min-h-11 items-center"}>
          Part of {project.groupName}
        </Link>
        <Link href="/projects" className={link + " inline-flex min-h-11 items-center"}>
          All projects
        </Link>
        {project.canEdit && (
          <Link href={`/my-programs/${project.classId}/project`} className={link + " inline-flex min-h-11 items-center"}>
            Edit the project
          </Link>
        )}
      </p>

      <PageTabs label="Project sections" base={`/projects/${project.id}`} tabs={[...TABS]} current={tab} />

      {tab === "steps" && (
        <section aria-labelledby="steps-heading" className="mt-6">
          <h2 id="steps-heading" className="font-display text-2xl font-black text-ink">
            Steps
          </h2>
          <Progress done={project.done} total={project.total} field={project.field} />
          {/* Each student ticks their own steps (Dec 12); a step is completed once every student has */}
          {steps === null ? (
            <p role="alert" className="mt-4 font-bold text-ink">
              The steps couldn&rsquo;t load right now. Please refresh the page in a minute.
            </p>
          ) : (
            steps.items.length > 0 && (
              <div className="mt-4">
                <TrackedList which="step" items={steps.items} view={steps.view} readOnly={!!viewingAs} name="the project steps" />
              </div>
            )
          )}
        </section>
      )}

      {tab === "notes" && (
        <>
          <section aria-labelledby="notes-heading" className="mt-6 rounded-lg border border-grey/40 border-t-[6px] border-t-orchid bg-white p-5">
            <h2 id="notes-heading" className="font-display text-2xl font-black text-ink">
              Our Notes
            </h2>
            {project.notes ? (
              <div className="mt-2 rounded border border-grey/30 bg-cream px-4 pb-4">
                <PlanText text={project.notes} />
              </div>
            ) : (
              <p className="mt-2 text-ink">No notes yet.{project.canEditNotes && " Add the group’s first ideas below."}</p>
            )}
            {project.notesUpdatedAt && (
              <p className="mt-3 text-sm text-ink/80">
                Last updated{project.notesUpdatedBy && <> by {project.notesUpdatedBy.name}</>} on{" "}
                <time dateTime={project.notesUpdatedAt}>{formatNewsDate(project.notesUpdatedAt)}</time>.
              </p>
            )}
            {project.notesUnavailable && (
              <p role="alert" className="mt-4 font-bold text-ink">
                Editing the notes isn&rsquo;t available right now. Please refresh the page in a minute.
              </p>
            )}
            {project.canEditNotes && (
              <details className="mt-3">
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink">Edit the notes</summary>
                <NotesForm projectId={project.id} personId={profile.id} notes={project.notes ?? ""} version={project.notesUpdatedAt} />
              </details>
            )}
          </section>

          {/* Projects belong to project teams (Dec 17): a team talks in its group chat, not Community */}
          <section aria-labelledby="discussion-heading" className="mt-6">
            <h2 id="discussion-heading" className="font-display text-2xl font-black text-ink">
              Team Chat
            </h2>
            <p className="mt-2 text-ink">Talk about the project with your team and your industry mentor in your team&rsquo;s chat.</p>
            <p className="mt-3">
              <Link href={`/messages/group/${project.classId}`} className={link + " inline-flex min-h-11 items-center"}>
                Open the team chat
              </Link>
            </p>
          </section>
        </>
      )}

      {tab === "feedback" && (
        <section aria-labelledby="feedback-heading" className="mt-6">
          <h2 id="feedback-heading" className="font-display text-2xl font-black text-ink">
            Feedback
          </h2>
          {!newest ? (
            <p className="mt-2 text-ink">No feedback yet.</p>
          ) : (
            <>
              <div className="mt-4">
                <FeedbackCard feedback={newest} />
              </div>
              {older.length > 0 && (
                <details className="mt-3">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink">
                    See older feedback ({older.length})
                  </summary>
                  <ul className="mt-2 grid gap-3">
                    {older.map((f) => (
                      <li key={f.id}>
                        <FeedbackCard feedback={f} />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
          {project.canEdit && (
            <div className="mt-6 overflow-hidden rounded-lg border border-teal/50 bg-white">
              <div className="flex items-center gap-3 border-b border-teal/50 bg-teal/10 px-5 py-3">
                <FeedbackIcon />
                <h3 className="font-display text-xl font-black text-ink">Add Feedback for the Students</h3>
              </div>
              <div className="px-5 pb-5">
                <FeedbackForm projectId={project.id} />
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}

/** One piece of feedback: who gave it (with their picture and role), when, and what they said */
function FeedbackCard({ feedback: f }: { feedback: ProjectFeedback }) {
  const who = f.author?.name ?? "A team member";
  return (
    <article className="overflow-hidden rounded-lg border border-teal/50 bg-white text-ink" aria-label={`Feedback from ${who}`}>
      <div className="flex items-center gap-3 border-b border-teal/50 bg-teal/10 px-4 py-3">
        <FeedbackIcon />
        {f.author && <PersonPicture person={f.author} size="sm" />}
        <p className="text-sm">
          <span className="font-bold">{who}</span>
          {f.author && f.author.role !== "student" && (
            <span className="ml-2 inline-block rounded border border-ink px-1.5 text-xs font-bold uppercase tracking-[0.14em]">
              {personTag(f.author) ?? ROLE_LABEL[f.author.role]}
            </span>
          )}
          <span className="block text-ink/80">
            <time dateTime={f.createdAt}>{formatNewsDate(f.createdAt)}</time>
          </span>
        </p>
      </div>
      <p className="whitespace-pre-line px-4 py-3">{f.body}</p>
    </article>
  );
}

/**
 * Feedback's look (Dec 12): teal, calm and supportive, with a light teal band and a
 * speech-bubble icon (not the deep red, which is only for error messages)
 */
function FeedbackIcon() {
  return (
    <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-teal">
      <MessageSquareText className="size-5 text-white" />
    </span>
  );
}
