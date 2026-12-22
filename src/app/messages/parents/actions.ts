"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { nudge } from "@/lib/live";
import { bird, sendFailure, supabase as adminDb } from "@/lib/clients";
import { getCurrentProfile } from "@/lib/roles";
import { moderate } from "@/lib/moderate";
import { PROGRAM_OFFICE_EMAIL } from "@/lib/contacts";
import { cleanText, isUuid } from "@/lib/text";
import {
  canSendParentNotices,
  NOTICE_BODY_LIMIT,
  NOTICE_TITLE_LIMIT,
  parentsFor,
  type Audience,
} from "@/lib/parent-notices";

/** savedAt changes after each successful send, so the form starts fresh (and only then) */
export type NoticeState = { message: string | null; error: string | null; savedAt: number };

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The "To" value from the form: "all", "group:<id>" or "family:<id>" */
function readAudience(value: string): Audience | null {
  if (value === "all") return { kind: "all" };
  const [kind, id] = value.split(":");
  if (!isUuid(id ?? "")) return null;
  if (kind === "group") return { kind: "group", classId: id };
  if (kind === "family") return { kind: "family", studentId: id };
  return null;
}

/**
 * Sends a message to parents. Facilitators and admins only, checked
 * here on the server, with who it can go to checked again (parentsFor). The text goes through
 * the automatic safety check like everything else; anything that isn't fine is not sent, with
 * the reason. The parents it went to are saved for "Seen by". If "Also email it" is ticked, each
 * parent who allows email gets a copy through Bird, logged in the Message Log like other emails.
 */
export async function sendParentNotice(previous: NoticeState, formData: FormData): Promise<NoticeState> {
  const fail = (error: string): NoticeState => ({ message: null, error, savedAt: previous.savedAt });
  const me = await getCurrentProfile();
  if (!me?.profile) return fail("Please log in again.");
  if (me.viewingAs) return fail("“View as” is read-only, so nothing can be sent.");
  const profile = me.profile;
  if (!canSendParentNotices(profile.role)) return fail("Only facilitators and admins can message parents.");

  const audience = readAudience(String(formData.get("to") ?? ""));
  const title = cleanText(String(formData.get("title") ?? ""));
  const body = String(formData.get("body") ?? "").trim();
  const alsoEmail = formData.get("email") === "on";

  if (!audience) return fail("Please choose who it’s for.");
  if (!title) return fail("Please add a title.");
  if (!body) return fail("Please write your message.");
  if (title.length > NOTICE_TITLE_LIMIT) return fail(`Please keep the title to ${NOTICE_TITLE_LIMIT} characters.`);
  if (body.length > NOTICE_BODY_LIMIT) return fail(`Please keep the message to ${NOTICE_BODY_LIMIT.toLocaleString()} characters.`);

  const parents = await parentsFor(profile, audience);
  if (parents === null) return fail("You can’t send to that group or family.");
  if (parents.length === 0) return fail("There are no parents linked to that group or student yet, so nothing was sent.");

  const check = await moderate({ text: `${title}\n${body}`, kind: "message", authorId: profile.id, where: "parent message" });
  if (check.outcome !== "sent") {
    const reason = check.outcome === "held" && check.category !== "safety" ? "A staff member would need to check this, so it wasn’t sent. Please change it." : (check.reason ?? "This message can’t be sent. Please change it.");
    return fail(reason);
  }

  const { data: notice, error } = await adminDb
    .from("parent_notices")
    .insert({
      author_id: profile.id,
      audience: audience.kind,
      class_id: audience.kind === "group" ? audience.classId : null,
      student_id: audience.kind === "family" ? audience.studentId : null,
      title,
      body,
      emailed: alsoEmail,
    })
    .select("id")
    .single();
  if (error || !notice) {
    console.error("Saving a parent message failed:", error?.message);
    return fail("Something went wrong, and your message wasn’t sent. Please try again.");
  }
  const { error: recipientError } = await adminDb
    .from("parent_notice_recipients")
    .insert(parents.map((parent_id) => ({ notice_id: notice.id, parent_id })));
  if (recipientError) {
    console.error("Saving who a parent message went to failed:", recipientError.message);
    await adminDb.from("parent_notices").delete().eq("id", notice.id);
    return fail("Something went wrong, and your message wasn’t sent. Please try again.");
  }

  const emailed = alsoEmail ? await emailParents(notice.id, parents, title, body, `${profile.first_name} ${profile.last_name}`) : 0;

  revalidatePath("/messages");
  revalidatePath("/messages/parents");
  revalidatePath("/messages/parents/sent");
  // Live updates: each parent's open inbox, and staff's Sent page, reload
  after(() => nudge([...parents.map((parent) => ({ parent })), { parentsSent: true as const }]));
  const people = parents.length === 1 ? "1 parent" : `${parents.length} parents`;
  const emailNote =
    emailed === null ? " The email copies couldn’t be sent. Please try again later." : ` ${emailed} email${emailed === 1 ? "" : "s"} on the way.`;
  return { message: `Sent to ${people}.${alsoEmail ? emailNote : ""}`, error: null, savedAt: Date.now() };
}

/**
 * An email copy to each parent who allows email, through Bird, logged in the messages table
 * (the admin Message Log) and linked to their row for the delivery status. Never logs the address
 * in the server log. Returns how many were handed to Bird, or null if the parents' email
 * addresses couldn't be loaded (then the message is marked as not emailed, so nobody is misled).
 * A few at a time, so a message to all parents doesn't run past the server's time limit.
 */
async function emailParents(noticeId: string, parentIds: string[], title: string, body: string, sender: string): Promise<number | null> {
  const { data, error: loadError } = await adminDb
    .from("profiles")
    .select("id, first_name, last_name, email, email_opt_in")
    .in("id", parentIds);
  if (loadError) {
    console.error("Loading parents' emails failed:", loadError.message);
    await adminDb.from("parent_notices").update({ emailed: false }).eq("id", noticeId);
    return null;
  }
  const html =
    `<p>${escapeHtml(body).replace(/\n/g, "<br>")}</p>` +
    `<p>From ${escapeHtml(sender)}, Example Youth Organization Bright Path</p>` +
    `<p>Questions? Email <a href="mailto:${PROGRAM_OFFICE_EMAIL}">${PROGRAM_OFFICE_EMAIL}</a>. Please don’t reply to this email.</p>`;

  type Parent = { id: string; first_name: string; last_name: string; email: string; email_opt_in: boolean };
  const wanted = ((data ?? []) as (Omit<Parent, "email"> & { email: string | null })[]).filter(
    (p): p is Parent => !!p.email && p.email_opt_in,
  );

  const sendOne = async (p: Parent): Promise<boolean> => {
    let birdId: string | null = null;
    let status = "failed_to_send";
    let failure: string | null = null;
    try {
      const sent = await bird.email.send({
        from: { email: "onboarding@messagebird.dev", name: "Example Youth Organization" },
        to: [p.email],
        subject: title,
        html: `<p>Hi ${escapeHtml(p.first_name)},</p>${html}`,
      });
      birdId = sent.id;
      status = sent.status;
    } catch (err) {
      failure = sendFailure(err);
      console.error("A parent message email failed to send");
    }
    const { data: logged, error } = await adminDb
      .from("messages")
      .insert({
        student_name: `${p.first_name} ${p.last_name} (parent)`,
        channel: "email",
        recipient: p.email,
        subject: title,
        bird_id: birdId,
        status,
        error: failure,
      })
      .select("id")
      .single();
    if (error || !logged) {
      console.error("Logging a parent message email failed:", error?.message);
    } else {
      await adminDb.from("parent_notice_recipients").update({ email_message_id: logged.id }).eq("notice_id", noticeId).eq("parent_id", p.id);
    }
    return birdId !== null;
  };

  let handed = 0;
  for (let i = 0; i < wanted.length; i += EMAILS_AT_ONCE) {
    const results = await Promise.all(wanted.slice(i, i + EMAILS_AT_ONCE).map(sendOne));
    handed += results.filter(Boolean).length;
  }
  return handed;
}

/** How many email copies go to Bird at the same time */
const EMAILS_AT_ONCE = 5;
