"use server";

import { LIMITS, overLimit, SLOW_DOWN } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { sendNewMessageAlerts } from "@/lib/message-alerts";
import { nudge } from "@/lib/live";
import { getActingAdmin } from "@/lib/admin";
import { canOpenChat, recentChatMessages, type ChatPlace } from "@/lib/chat";
import { directSendProblem, hasDirectMessages, pairOf } from "@/lib/direct";
import { blockedEitherWay } from "@/lib/blocks";
import { redirect } from "next/navigation";
import { CHAT_LIMIT } from "@/lib/chat-limits";
import { supabase as adminDb } from "@/lib/clients";
import { PAUSED_ERROR } from "@/lib/consequences";
import { moderate } from "@/lib/moderate";
import { PATTERN_WINDOW, REASONS } from "@/lib/moderation";
import { getEditor, mentorCleared, TRAINING_NOT_COMPLETE } from "@/lib/roles";
import { postingState } from "@/lib/standing";
import { cleanText, isUuid } from "@/lib/text";

export type ChatFormState = {
  error: string | null;
  /** Kept when the message isn't sent, so they don't lose what they wrote */
  body: string;
  /** Changes after each sent message, so the box starts empty */
  savedAt: number;
};

const TRY_AGAIN = "Something went wrong, and your message wasn't sent. Please try again.";

/**
 * Send a message in a group chat, or in a one-on-one conversation between
 * two students (part 2). A group chat: only people in the group (and admins). One-on-one:
 * only its two students, while both have one-on-one messages on and there's no block. Never
 * parents, a mentor who isn't cleared, someone whose posting is paused, or "View as".
 * The automatic check comes first:
 *   sent    → saved, and everyone in the chat sees it
 *   held    → NOT sent: the writer is told, and the text waits for staff on Review (a safety
 *             signal also emails the admins right away)
 *   blocked → NOT sent: the writer sees why
 * Saved with the secret key: messages are only ever added by our server, after the check.
 */
export async function sendChatMessage(previous: ChatFormState, formData: FormData): Promise<ChatFormState> {
  const classId = String(formData.get("groupId") ?? "");
  const conversationId = String(formData.get("conversationId") ?? "");
  const body = cleanText(formData.get("body"));
  const fail = (error: string): ChatFormState => ({ error, body, savedAt: previous.savedAt });

  const editor = await getEditor();
  if ("error" in editor) return fail(editor.error);
  const { profile } = editor;
  if (profile.role === "parent") return fail("Parents aren't in group chats.");
  if (!mentorCleared(profile)) return fail(TRAINING_NOT_COMPLETE);
  const place: ChatPlace | null = isUuid(classId)
    ? { classId }
    : isUuid(conversationId)
      ? { conversationId }
      : null;
  if (!place) return fail(TRY_AGAIN);
  const standing = await postingState(profile);
  if (standing !== "ok") return fail(standing === "paused" ? PAUSED_ERROR : TRY_AGAIN);
  if (!body) return fail("Please write a message to send.");
  if (body.length > CHAT_LIMIT) return fail(`Messages need to be ${CHAT_LIMIT.toLocaleString("en-US")} characters or fewer.`);
  if ("classId" in place) {
    if (!(await canOpenChat(profile, place.classId).catch(() => false))) return fail("You can only send messages in your own group's chat.");
  } else {
    const problem = await directSendProblem(profile, place.conversationId).catch(() => TRY_AGAIN);
    if (problem) return fail(problem);
  }
  // Rate limit, counted only once the message passes its checks (code review)
  if (await overLimit(`chat:${profile.id}`, LIMITS.chatPerPerson, profile.email)) return fail(SLOW_DOWN);

  const check = await moderate({
    text: body,
    kind: "message",
    authorId: profile.id,
    recent: await recentChatMessages(place, profile.id, PATTERN_WINDOW),
    // "group <id> chat" or "direct <id>", so a held message shows on Review with where it was
    where: "classId" in place ? `group ${place.classId} chat` : `direct ${place.conversationId}`,
  });
  if (check.outcome === "blocked") return fail(check.reason ?? REASONS.language);
  if (check.outcome === "held") {
    return fail(
      check.category === "safety"
        ? (check.reason ?? REASONS.safety)
        : "This wasn't sent because part of it may be unkind. A staff member will look at it. Please change it and try again.",
    );
  }

  const { error } = await adminDb.from("chat_messages").insert({
    class_id: "classId" in place ? place.classId : null,
    conversation_id: "conversationId" in place ? place.conversationId : null,
    author_id: profile.id,
    body,
    moderation_check_id: check.checkId,
  });
  if (error) {
    console.error("Saving a chat message failed:", error.message);
    return fail(TRY_AGAIN);
  }
  revalidatePath("classId" in place ? `/messages/group/${place.classId}` : `/messages/direct/${place.conversationId}`);
  revalidatePath("/messages");
  // New-message alerts: emailed after this answers, so they never wait for them
  const origin = (await headers()).get("origin");
  after(() => sendNewMessageAlerts(place, profile.id, origin).catch((err) => console.error("Message alerts failed:", String(err).slice(0, 200))));
  // Live updates: the chat's open pages reload (a nudge with no message in it)
  after(() => nudge(["classId" in place ? { group: place.classId } : { direct: place.conversationId }]));
  return { error: null, body: "", savedAt: Date.now() };
}

/**
 * Admins remove a chat message for good. Recorded in the audit log first,
 * with a copy of the text; if the record can't be saved, nothing is removed. Returns null, or
 * why it didn't work.
 */
export async function removeChatMessage(messageId: string): Promise<string | null> {
  const admin = await getActingAdmin();
  if (!admin) return "Only admins can remove messages.";
  if (!isUuid(messageId)) return "Something went wrong, and nothing was changed. Please try again.";
  const { data: message } = await adminDb
    .from("chat_messages")
    .select("id, class_id, conversation_id, author_id, body")
    .eq("id", messageId)
    .maybeSingle();
  if (!message) return "That message isn't there any more. Please reload the page.";

  const { data: logged, error: logError } = await adminDb
    .from("moderation_actions")
    .insert({
      admin_id: admin.id,
      action: "remove",
      kind: "message",
      item_id: message.id,
      author_id: message.author_id,
      content: message.body,
    })
    .select("id")
    .single();
  if (logError || !logged) {
    console.error("Recording a chat message removal failed:", logError?.message);
    return "Something went wrong, and nothing was changed. Please try again.";
  }
  // Its open reports are dealt with ("actioned"), while they still point to it; the copy of the
  // text stays on each report. Put back if the removal doesn't work.
  const { data: closed, error: reportError } = await adminDb
    .from("reports")
    .update({ status: "actioned", resolved_at: new Date().toISOString(), resolved_by: admin.id })
    .eq("message_id", message.id)
    .eq("status", "open")
    .select("id");
  if (reportError) console.error("Closing a removed message's reports failed:", reportError.message);

  const { error } = await adminDb.from("chat_messages").delete().eq("id", message.id);
  if (error) {
    console.error("Removing a chat message failed:", error.message);
    await adminDb.from("moderation_actions").delete().eq("id", logged.id);
    const reopen = (closed ?? []).map((r) => r.id as string);
    if (reopen.length) {
      await adminDb.from("reports").update({ status: "open", resolved_at: null, resolved_by: null }).in("id", reopen);
    }
    return "Something went wrong, and nothing was changed. Please try again.";
  }
  revalidatePath(message.class_id ? `/messages/group/${message.class_id}` : `/messages/direct/${message.conversation_id}`);
  revalidatePath("/messages");
  revalidatePath("/admin/review");
  // Live updates: it goes from the chat's open pages too
  after(() => nudge([message.class_id ? { group: message.class_id as string } : { direct: message.conversation_id as string }]));
  revalidatePath("/admin/audit-log");
  return null;
}

/**
 * A student turns one-on-one messages on or off (off by default, their own choice).
 * Turning them off stops new messages both ways; earlier messages stay, so staff can still
 * review them if they need to.
 */
export async function setDirectMessages(on: boolean): Promise<string | null> {
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  const { profile } = editor;
  if (!hasDirectMessages(profile)) return "One-on-one messages are for students in Bright Path.";
  const { error } = await adminDb.from("profiles").update({ direct_messages_on: on }).eq("id", profile.id);
  if (error) {
    console.error("Saving the one-on-one setting failed:", error.message);
    return "Something went wrong, and nothing was changed. Please try again.";
  }
  revalidatePath("/messages");
  revalidatePath("/messages/direct", "layout");
  return null;
}

/**
 * A student opens a conversation with another student: both must have one-on-one messages
 * on, with no block either way. Opens their existing conversation if they already have one.
 */
export async function startConversation(formData: FormData): Promise<void> {
  const otherId = String(formData.get("otherId") ?? "");
  const editor = await getEditor();
  if ("error" in editor) redirect("/messages?direct=error");
  const { profile } = editor;
  if (!hasDirectMessages(profile) || !profile.direct_messages_on || !isUuid(otherId) || otherId === profile.id) {
    redirect("/messages?direct=error");
  }
  // A student whose posting is paused can't start new conversations either
  if ((await postingState(profile)) !== "ok") redirect("/messages?direct=paused");
  const { data: other } = await adminDb
    .from("profiles")
    .select("id, role, direct_messages_on")
    .eq("id", otherId)
    .maybeSingle();
  if (!other || other.role !== "student" || !other.direct_messages_on) redirect("/messages?direct=unavailable");
  if (await blockedEitherWay(profile, { id: otherId, role: "student" })) redirect("/messages?direct=unavailable");

  // Their conversation: made now, or the one they already have (one per pair)
  const pair = pairOf(profile.id, otherId);
  const { error: saveError } = await adminDb
    .from("direct_conversations")
    .upsert(pair, { onConflict: "student_a,student_b", ignoreDuplicates: true });
  const { data: conversation, error: loadError } = await adminDb
    .from("direct_conversations")
    .select("id")
    .eq("student_a", pair.student_a)
    .eq("student_b", pair.student_b)
    .maybeSingle();
  if (saveError || loadError || !conversation) {
    console.error("Opening a conversation failed:", (saveError ?? loadError)?.message ?? "not found");
    redirect("/messages?direct=error");
  }
  revalidatePath("/messages");
  redirect(`/messages/direct/${conversation.id}`);
}
