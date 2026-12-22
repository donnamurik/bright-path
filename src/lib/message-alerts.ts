import { bird, sendFailure, supabase as adminDb } from "@/lib/clients";
import { isDemoEmail } from "@/lib/demo";
import { isQuietHoursNow } from "@/lib/program-days";
import { quietFor } from "@/lib/quiet-hours";
import type { Role } from "@/lib/roles";
import { alertsOn } from "@/lib/alert-rules";

/**
 * New-message alerts: an email that says there's a new message, never
 * what it says, with a link to the app.
 *  - Only to people who turned alerts on (students, mentors: off until they turn them on; facilitators
 *    and admins: on unless they turn them off) and who get emails (email_opt_in).
 *  - At most one per conversation until they open it (message_alert_state).
 *  - None during quiet hours, and no catch-up email afterwards: it waits in the app.
 *  - Email only for now: texts wait for the US carrier registration.
 *  - PROTOTYPE: only demo accounts with demo addresses (@messagebird.dev) are ever emailed.
 *  - Not while they're in the conversation (opened in the last 10 minutes), from the code review.
 * Read and written with the secret key. Failures are logged without names, emails or text.
 */

/** Which conversation: a group's chat, or a one-on-one conversation between two students */
export type AlertPlace = { classId: string } | { conversationId: string };

export function placeKey(place: AlertPlace): string {
  return "classId" in place ? `group:${place.classId}` : `direct:${place.conversationId}`;
}

/** One column of the rows whose `match` is one of these ids, without repeats ([] if it fails) */
async function pick(table: string, column: string, match: string, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const { data, error } = await adminDb.from(table).select(column).in(match, ids);
  if (error) {
    console.error(`Message alerts: loading ${table} failed:`, error.message);
    return [];
  }
  return [...new Set((data as unknown as Record<string, string>[]).map((r) => r[column]))];
}

/** Everyone in the conversation except the sender (a group: its students, facilitators and cleared mentors) */
async function peopleIn(place: AlertPlace, senderId: string): Promise<string[]> {
  if ("conversationId" in place) {
    const { data } = await adminDb.from("direct_conversations").select("student_a, student_b").eq("id", place.conversationId).maybeSingle();
    return data ? [data.student_a as string, data.student_b as string].filter((id) => id !== senderId) : [];
  }
  const ids = [place.classId];
  const [students, facilitators, mentors] = await Promise.all([
    pick("enrollments", "student_id", "class_id", ids),
    pick("class_instructors", "instructor_id", "class_id", ids),
    pick("class_mentors", "mentor_id", "class_id", ids),
  ]);
  return [...new Set([...students, ...facilitators, ...mentors])].filter((id) => id !== senderId);
}

/**
 * After a message is sent (it passed the automatic check): emails an alert to the people in the
 * conversation who should get one. Runs after the sender's page has answered (next/server
 * `after`), so they never wait for it. origin is the app's address, for the link.
 */
export async function sendNewMessageAlerts(place: AlertPlace, senderId: string, origin: string | null): Promise<void> {
  // Quiet hours: nights for everyone; school hours and Bright Path Saturdays for students only
  const at = new Date();
  const [quietForStudents, quietForAdults] = await Promise.all([isQuietHoursNow(at, "student"), isQuietHoursNow(at, "adult")]);
  if (quietForStudents && quietForAdults) return;
  // One-on-one conversations are only between students
  if ("conversationId" in place && quietForStudents) return;
  const key = placeKey(place);
  const people = await peopleIn(place, senderId);
  if (people.length === 0) return;

  // Not to anyone who blocked the sender, or whom the sender blocked: the message is
  // hidden from them anyway. If the blocks can't be loaded, send nothing rather than risk it.
  const { data: blockRows, error: blockError } = await adminDb
    .from("blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.eq.${senderId},blocked_id.eq.${senderId}`);
  if (blockError) {
    console.error("Message alerts: loading blocks failed, so no alerts were sent:", blockError.message);
    return;
  }
  const blocked = new Set((blockRows ?? []).map((b) => (b.blocker_id === senderId ? b.blocked_id : b.blocker_id) as string));

  const [{ data: profiles, error: profileError }, { data: states, error: stateError }, group] = await Promise.all([
    adminDb
      .from("profiles")
      .select("id, role, first_name, email, email_opt_in, message_alerts, training_complete, is_demo")
      .in("id", people),
    adminDb.from("message_alert_state").select("profile_id, alerted_at, opened_at").eq("place", key).in("profile_id", people),
    "classId" in place ? adminDb.from("classes").select("name").eq("id", place.classId).maybeSingle() : Promise.resolve(null),
  ]);
  // Without these, "at most one alert" can't be checked: send nothing rather than send twice
  if (profileError || stateError) {
    console.error("Message alerts: loading people or alert history failed:", (profileError ?? stateError)!.message);
    return;
  }
  type State = { profile_id: string; alerted_at: string | null; opened_at: string | null };
  const state = new Map(((states ?? []) as State[]).map((s) => [s.profile_id, s]));
  type Person = {
    id: string;
    role: Role;
    first_name: string;
    email: string | null;
    email_opt_in: boolean;
    message_alerts: boolean | null;
    training_complete: boolean;
    is_demo: boolean;
  };
  const now = Date.now();
  const toAlert = ((profiles ?? []) as Person[]).filter((p) => {
    if (blocked.has(p.id) || !p.email || !p.is_demo || !isDemoEmail(p.email) || !p.email_opt_in) return false;
    if (quietFor(p.role) === "student" ? quietForStudents : quietForAdults) return false;
    if (!alertsOn(p.role, p.message_alerts)) return false;
    if (p.role === "mentor" && !p.training_complete) return false; // no contact before clearance
    const s = state.get(p.id);
    // They're in the conversation right now (opened in the last few minutes): they'll see it there
    if (s?.opened_at && now - new Date(s.opened_at).getTime() < ACTIVE_MINUTES * 60_000) return false;
    // Already alerted, and they haven't opened the conversation since: no second alert
    if (s?.alerted_at && (!s.opened_at || s.opened_at < s.alerted_at)) return false;
    return true;
  });
  if (toAlert.length === 0) return;

  const groupName = (group?.data?.name as string | undefined) ?? undefined;
  const where = groupName ? `your ${groupName} group chat` : "a one-on-one conversation";
  const link = origin ? `${origin}/messages` : null;

  for (const p of toAlert) {
    // Claim the alert first, so two messages sent at the same moment can't both email them
    const previous = state.get(p.id)?.alerted_at ?? null;
    if (!(await claimAlert(p.id, key, previous, state.has(p.id)))) continue;

    let birdId: string | null = null;
    let status = "failed_to_send";
    let failure: string | null = null;
    try {
      const sent = await bird.email.send({
        from: { email: "onboarding@messagebird.dev", name: "Example Youth Organization" },
        to: [p.email!],
        subject: "You have a new message in Bright Path",
        html:
          `<p>Hi ${escapeHtml(p.first_name)},</p>` +
          `<p>There's a new message for you in ${escapeHtml(where)}. Open the Bright Path app to read it.</p>` +
          (link ? `<p><a href="${link}">Open Messages</a></p>` : "") +
          (quietFor(p.role) === "student"
            ? "<p>You won't get another email about this conversation until you open it, and none at night, during school hours or during Bright Path on Saturdays. "
            : "<p>You won't get another email about this conversation until you open it, and none at night. ") +
          "You can turn these emails off in Notification Settings, in your account menu.</p>",
      });
      birdId = sent.id;
      status = sent.status;
    } catch (err) {
      failure = sendFailure(err);
      console.error("A new-message alert failed to send");
      // Not sent: put the alert time back, so the next message can try again
      await adminDb.from("message_alert_state").update({ alerted_at: previous }).eq("profile_id", p.id).eq("place", key);
    }
    const { error: logError } = await adminDb.from("messages").insert({
      student_name: `${p.first_name} (new-message alert)`,
      channel: "email",
      recipient: p.email!,
      subject: "New-message alert",
      bird_id: birdId,
      status,
      error: failure,
    });
    if (logError) console.error("Message alerts: logging failed:", logError.message);
  }
}

/**
 * Someone reacted to their message: an email to the writer that says so,
 * never who or which message (they open the app to see), with the same rules as new-message
 * alerts: their alert setting, emails on, quiet hours, demo accounts only, and at most one email per
 * conversation until they open it (shared with new-message alerts, so a busy chat can't flood
 * them). Not for their own reaction, and not across a block. Runs after the reactor's page answers.
 */
export async function sendReactionAlert(place: AlertPlace, writerId: string, reactorId: string, origin: string | null): Promise<void> {
  if (writerId === reactorId) return;
  const key = placeKey(place);
  const [{ data: p, error }, { data: s, error: stateError }, { data: blockRows, error: blockError }, group] = await Promise.all([
    adminDb
      .from("profiles")
      .select("id, role, first_name, email, email_opt_in, message_alerts, training_complete, is_demo")
      .eq("id", writerId)
      .maybeSingle(),
    adminDb.from("message_alert_state").select("alerted_at, opened_at").eq("place", key).eq("profile_id", writerId).maybeSingle(),
    adminDb
      .from("blocks")
      .select("blocker_id")
      .or(`and(blocker_id.eq.${writerId},blocked_id.eq.${reactorId}),and(blocker_id.eq.${reactorId},blocked_id.eq.${writerId})`),
    "classId" in place ? adminDb.from("classes").select("name").eq("id", place.classId).maybeSingle() : Promise.resolve(null),
  ]);
  // Without these, the rules can't be checked: send nothing
  if (error || stateError || blockError) {
    console.error("Reaction alerts: loading failed:", (error ?? stateError ?? blockError)!.message);
    return;
  }
  if (!p || (blockRows ?? []).length > 0) return;
  const role = p.role as Role;
  const email = p.email as string | null;
  if (!email || !p.is_demo || !isDemoEmail(email) || !p.email_opt_in) return;
  if (!alertsOn(role, p.message_alerts as boolean | null)) return;
  if (role === "mentor" && !p.training_complete) return;
  if (await isQuietHoursNow(new Date(), quietFor(role))) return;
  const alertedAt = (s?.alerted_at as string | null) ?? null;
  const openedAt = (s?.opened_at as string | null) ?? null;
  if (openedAt && Date.now() - new Date(openedAt).getTime() < ACTIVE_MINUTES * 60_000) return; // they're in it now
  if (alertedAt && (!openedAt || openedAt < alertedAt)) return; // already alerted since they last opened it
  if (!(await claimAlert(writerId, key, alertedAt, !!s))) return;

  const groupName = (group?.data?.name as string | undefined) ?? undefined;
  const where = groupName ? `your ${groupName} group chat` : "a one-on-one conversation";
  const link = origin ? `${origin}/messages` : null;
  let birdId: string | null = null;
  let status = "failed_to_send";
  let failure: string | null = null;
  try {
    const sent = await bird.email.send({
      from: { email: "onboarding@messagebird.dev", name: "Example Youth Organization" },
      to: [email],
      subject: "Someone reacted to your message in Bright Path",
      html:
        `<p>Hi ${escapeHtml(p.first_name as string)},</p>` +
        `<p>Someone reacted to your message in ${escapeHtml(where)}. Open the Bright Path app to see who.</p>` +
        (link ? `<p><a href="${link}">Open Messages</a></p>` : "") +
        "<p>You won't get another email about this conversation until you open it, and none during quiet hours. " +
        "You can turn these emails off in Notification Settings, in your account menu.</p>",
    });
    birdId = sent.id;
    status = sent.status;
  } catch (err) {
    failure = sendFailure(err);
    console.error("A reaction alert failed to send");
    await adminDb.from("message_alert_state").update({ alerted_at: alertedAt }).eq("profile_id", writerId).eq("place", key);
  }
  const { error: logError } = await adminDb.from("messages").insert({
    student_name: `${p.first_name as string} (reaction alert)`,
    channel: "email",
    recipient: email,
    subject: "Reaction alert",
    bird_id: birdId,
    status,
    error: failure,
  });
  if (logError) console.error("Reaction alerts: logging failed:", logError.message);
}

/** Opened in the last this-many minutes counts as being in the conversation now (from the code review) */
const ACTIVE_MINUTES = 10;

/**
 * Records "alerted now" for them and this conversation, only if nobody else did since we looked
 * (alerted_at is still what we read). True if this run may send the email.
 */
async function claimAlert(profileId: string, place: string, previous: string | null, hasRow: boolean): Promise<boolean> {
  const at = new Date().toISOString();
  if (!hasRow) {
    const { data, error } = await adminDb
      .from("message_alert_state")
      .upsert({ profile_id: profileId, place, alerted_at: at }, { onConflict: "profile_id,place", ignoreDuplicates: true })
      .select("profile_id");
    if (error) console.error("Message alerts: claiming an alert failed:", error.message);
    return !error && (data ?? []).length === 1;
  }
  let query = adminDb.from("message_alert_state").update({ alerted_at: at }).eq("profile_id", profileId).eq("place", place);
  query = previous === null ? query.is("alerted_at", null) : query.eq("alerted_at", previous);
  const { data, error } = await query.select("profile_id");
  if (error) console.error("Message alerts: claiming an alert failed:", error.message);
  return !error && (data ?? []).length === 1;
}

/** They opened the conversation: the next new message may send one alert again */
export async function markConversationOpened(profileId: string, place: AlertPlace): Promise<void> {
  const { error } = await adminDb
    .from("message_alert_state")
    .upsert({ profile_id: profileId, place: placeKey(place), opened_at: new Date().toISOString() }, { onConflict: "profile_id,place" });
  if (error) console.error("Message alerts: saving when a conversation was opened failed:", error.message);
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
