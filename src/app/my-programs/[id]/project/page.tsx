import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquareText } from "lucide-react";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getGroupPage } from "@/lib/groups";
import { getGroupProject } from "@/lib/projects";
import { stepLine } from "@/lib/project-limits";
import { getCurrentProfile, requireAnyRole } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { FeedbackForm, ProjectForm } from "@/app/projects/project-forms";

export const metadata: Metadata = { title: "Edit Project · Bright Path" };

type Params = Promise<{ id: string }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Adding or editing a group's project: its name, career field, description and
 * steps, with a live preview of what the students see and Feedback for the Students beside it (
 * Dec 10). For the group's facilitators, its mentors and admins only (anyone else gets "not
 * found"); "View as" is read-only. Every save goes through the automatic check
 * (src/app/projects/actions.ts).
 */
export default function EditProjectPage({ params }: { params: Params }) {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Edit params={params} />
      </Suspense>
    </main>
  );
}

async function Edit({ params }: { params: Params }) {
  const { profile } = await requireAnyRole(["instructor", "mentor", "admin"]);
  const viewingAs = (await getCurrentProfile())?.viewingAs ?? null;
  const { id } = await params;
  const [group, project] = await Promise.all([
    getGroupPage(profile, id, { readOnly: !!viewingAs }),
    getGroupProject(profile, id, { readOnly: !!viewingAs }),
  ]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual"
  // Projects belong to project teams (Dec 17: "the project team is the work unit")
  if (!group || !group.canEdit || group.kind !== "team") notFound();

  return (
    <>
      <PageHeading
        eyebrow={group.kind === "team" ? (project ? "Edit the Brief" : "Add the Brief") : project ? "Edit Project" : "Add the Project"}
        title={group.name}
      />
      <p className="mt-4 flex flex-wrap gap-x-6">
        <Link href={`/my-programs/${group.id}`} className={link + " inline-flex min-h-11 items-center"}>
          Back to the group&rsquo;s page
        </Link>
        {project && (
          <Link href={`/projects/${project.id}`} className={link + " inline-flex min-h-11 items-center"}>
            Back to the project
          </Link>
        )}
      </p>
      <ProjectForm
        classId={group.id}
        projectId={project?.id ?? ""}
        version={project?.updatedAt ?? ""}
        title={project?.title ?? ""}
        field={project?.field ?? ""}
        description={project?.description ?? ""}
        isTeam={group.kind === "team"}
        client={project?.client ?? ""}
        deliverable={project?.deliverable ?? ""}
        steps={(project?.steps ?? []).map(stepLine).join("\n")}
        doneSteps={(project?.steps ?? []).filter((s) => s.done).map(stepLine)}
        side={
          project ? (
            // Teal, with a light band and a speech-bubble icon, like the project page's feedback (Dec 12)
            <section aria-labelledby="feedback-heading" className="overflow-hidden rounded-lg border border-teal/50 bg-white">
              <div className="flex items-center gap-3 border-b border-teal/50 bg-teal/10 px-5 py-3">
                <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-teal">
                  <MessageSquareText className="size-5 text-white" />
                </span>
                <h2 id="feedback-heading" className="font-display text-xl font-black text-ink">
                  Feedback for the Students
                </h2>
              </div>
              <div className="px-5 pb-5">
                <p className="mt-3 text-sm text-ink">Shows on the project page for everyone in the group.</p>
                <FeedbackForm projectId={project.id} />
              </div>
            </section>
          ) : undefined
        }
      />
    </>
  );
}
