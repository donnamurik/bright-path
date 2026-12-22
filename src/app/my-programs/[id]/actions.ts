"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { checkGroupText as checkText, groupEditor as editorFor } from "@/lib/group-edits";
import { isSessionKind, LOCATION_LIMIT, NOTE_LIMIT, PLAN_LIMIT, SUMMARY_LIMIT } from "@/lib/groups";
import { isSlackLink, isWhatsAppLink, tidyChatLink } from "@/lib/group-limits";
import { getEditor } from "@/lib/roles";
import { cleanText, isUuid } from "@/lib/text";

/**
 * Saving a group's summary and plan, and a Saturday's kind, location and "This week" note
 *. Only the group's facilitators, its mentors and admins; "View as" is read-only.
 * Only these fields: never the name, dates, times or who's in the group. Saved with the secret
 * key after the checks below.
 *
 * Every text goes through the automatic check, whoever wrote it (decided Nov 22). Plans and
 * notes may include ordinary links, and a Saturday's location may be a company's address;
 * everything else is checked as usual. Anything flagged is not saved, with a plain reason, and
 * the check is recorded for the admins (safety signals email them right away).
 */

/**
 * values: what was typed, sent back when a save is refused, so the form keeps it (React resets
 * a form after each save; the form shows these instead of the last saved version)
 */
export type FormState = { error: string | null; message: string | null; savedAt: number; values?: Record<string, string> };

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";

function refresh(classId: string) {
  revalidatePath("/my-programs");
  revalidatePath(`/my-programs/${classId}`);
}

/** The group's summary and plan for the season */
export async function saveGroupPlan(previous: FormState, formData: FormData): Promise<FormState> {
  const classId = String(formData.get("classId") ?? "");
  const summary = cleanText(formData.get("summary"));
  const plan = cleanText(formData.get("plan"));
  // When the plan was last saved, as the form saw it ("" if never)
  const version = String(formData.get("version") ?? "");
  const fail = (error: string): FormState => ({ error, message: null, savedAt: previous.savedAt, values: { summary, plan } });

  if (!isUuid(classId)) return fail(TRY_AGAIN);
  const profile = await editorFor(classId);
  if (typeof profile === "string") return fail(profile);
  if (summary.length > SUMMARY_LIMIT) return fail(`The summary needs to be ${SUMMARY_LIMIT} characters or fewer.`);
  if (plan.length > PLAN_LIMIT) return fail(`The plan needs to be ${PLAN_LIMIT.toLocaleString("en-US")} characters or fewer.`);

  const problems = await Promise.all([
    checkText(profile, summary, `group ${classId} summary`, { links: true }),
    checkText(profile, plan, `group ${classId} plan`, { links: true }),
  ]);
  const problem = problems.find((p) => p !== null);
  if (problem) return fail(problem);

  // Only if nobody else saved since this person opened the page (facilitators and mentors can
  // edit at the same time): otherwise their changes would be overwritten without anyone knowing
  let query = adminDb
    .from("classes")
    .update({
      description: summary || null,
      curriculum: plan || null,
      plan_updated_at: new Date().toISOString(),
      plan_updated_by: profile.id,
    })
    .eq("id", classId);
  query = version ? query.eq("plan_updated_at", version) : query.is("plan_updated_at", null);
  const { data: saved, error } = await query.select("id");
  if (error) {
    console.error("Saving a group's plan failed:", error.message);
    return fail(TRY_AGAIN);
  }
  if (!saved?.length) {
    return fail(
      "Someone else saved changes since you opened this page, so yours weren't saved. Copy your text, reload the page to see their changes, then add yours.",
    );
  }
  refresh(classId);
  return { error: null, message: "Saved. Everyone in the group can see it now.", savedAt: Date.now() };
}

/** A Saturday's kind (project work, workshop or site visit), location and "This week" note */
export async function saveSession(previous: FormState, formData: FormData): Promise<FormState> {
  const classId = String(formData.get("classId") ?? "");
  const sessionId = String(formData.get("sessionId") ?? "");
  const kind = formData.get("kind");
  const location = cleanText(formData.get("location")).replace(/\s+/g, " ");
  const notes = cleanText(formData.get("notes"));
  const fail = (error: string): FormState => ({
    error,
    message: null,
    savedAt: previous.savedAt,
    values: { kind: String(kind ?? ""), location, notes },
  });

  if (!isUuid(classId) || !isUuid(sessionId) || !isSessionKind(kind)) return fail(TRY_AGAIN);
  const profile = await editorFor(classId);
  if (typeof profile === "string") return fail(profile);
  if (location.length > LOCATION_LIMIT) return fail(`The place needs to be ${LOCATION_LIMIT} characters or fewer.`);
  if (notes.length > NOTE_LIMIT) return fail(`The note needs to be ${NOTE_LIMIT.toLocaleString("en-US")} characters or fewer.`);

  const problems = await Promise.all([
    checkText(profile, location, `group ${classId} session ${sessionId} place`, { addresses: true, links: true }),
    checkText(profile, notes, `group ${classId} session ${sessionId} note`, { links: true }),
  ]);
  const problem = problems.find((p) => p !== null);
  if (problem) return fail(problem);

  // Only an upcoming Saturday of this group (earlier ones are history), and only these three fields
  const { data, error } = await adminDb
    .from("sessions")
    .update({ kind, location: location || null, notes: notes || null })
    .eq("id", sessionId)
    .eq("class_id", classId)
    .gte("ends_at", new Date().toISOString())
    .select("id");
  if (error) {
    console.error("Saving a Saturday failed:", error.message);
    return fail(TRY_AGAIN);
  }
  if (!data?.length) return fail("That Saturday has already happened or isn't there any more. Please reload the page.");
  refresh(classId);
  return { error: null, message: "Saved.", savedAt: Date.now() };
}

/**
 * A group's Slack and WhatsApp links: admins only (Nov 29), not in "View as".
 * Only a real Slack address or WhatsApp group invite is accepted (isSlackLink, isWhatsAppLink;
 * the database checks the same). An empty box removes that link.
 */
export async function saveChatLinks(previous: FormState, formData: FormData): Promise<FormState> {
  const classId = String(formData.get("classId") ?? "");
  const slack = tidyChatLink(cleanText(formData.get("slack")), "slack");
  const whatsapp = tidyChatLink(cleanText(formData.get("whatsapp")), "whatsapp");
  const fail = (error: string): FormState => ({ error, message: null, savedAt: previous.savedAt, values: { slack, whatsapp } });

  if (!isUuid(classId)) return fail(TRY_AGAIN);
  const editor = await getEditor();
  if ("error" in editor) return fail(editor.error);
  if (editor.profile.role !== "admin") return fail("Only admins can change a group's chat links.");
  if (slack && !isSlackLink(slack)) return fail("The Slack link needs to start with https:// and be a slack.com address.");
  if (whatsapp && !isWhatsAppLink(whatsapp)) {
    return fail("The WhatsApp link needs to be a group invite link that starts with https://chat.whatsapp.com/.");
  }

  const { error } = await adminDb.from("group_chat_links").upsert(
    {
      class_id: classId,
      slack_url: slack || null,
      whatsapp_url: whatsapp || null,
      updated_at: new Date().toISOString(),
      updated_by: editor.profile.id,
    },
    { onConflict: "class_id" },
  );
  if (error) {
    console.error("Saving a group's chat links failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh(classId);
  revalidatePath("/student"); // students' home pages show the group's links too
  return { error: null, message: "Saved. The group's page shows the links now.", savedAt: Date.now() };
}
