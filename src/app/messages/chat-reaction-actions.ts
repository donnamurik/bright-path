"use server";

import { revalidatePath } from "next/cache";
import { nudge } from "@/lib/live";
import { headers } from "next/headers";
import { after } from "next/server";
import { sendReactionAlert } from "@/lib/message-alerts";
import { findVisibleMessage } from "@/lib/chat";
import { isChatReaction } from "@/lib/chat-limits";
import { supabase as adminDb } from "@/lib/clients";
import { PAUSED_ERROR } from "@/lib/consequences";
import { directSendProblem } from "@/lib/direct";
import { getEditor, mentorCleared, TRAINING_NOT_COMPLETE } from "@/lib/roles";
import { postingState } from "@/lib/standing";
import { isUuid } from "@/lib/text";

const TRY_AGAIN = "Your reaction couldn't be saved. Please try again in a minute.";

/**
 * React to a chat message, or take the reaction back by pressing the same one
 * again; pressing a different one swaps it (one per person per message). The same people as can
 * send a message there: a group chat's students, facilitators, cleared mentors and admins; a
 * one-on-one conversation's two students while it's open. Never parents, "View as", or someone whose
 * posting is paused, and never on a message they can't see (a block either way). A new reaction
 * emails the message's writer (Dec 12, sendReactionAlert, with the new-message alert rules).
 * Taking their own back works even while paused or after a one-on-one closes, like Community. Saved with the secret key after these checks (the table has no write rules).
 * Returns an error to show, or null.
 */
export async function reactToChatMessage(messageId: string, kind: string): Promise<string | null> {
  if (!isUuid(messageId) || !isChatReaction(kind)) return TRY_AGAIN;
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  const { profile } = editor;
  if (profile.role === "parent") return "Parents aren't in group chats.";
  if (!mentorCleared(profile)) return TRAINING_NOT_COMPLETE;
  const message = await findVisibleMessage(profile, messageId).catch(() => null);
  if (!message) return "That message isn't available any more.";
  const done = () => {
    revalidatePath(message.classId ? `/messages/group/${message.classId}` : `/messages/direct/${message.conversationId}`);
    // Live updates: the chat's open pages show the reaction too
    after(() => nudge([message.classId ? { group: message.classId } : { direct: message.conversationId! }]));
    return null;
  };

  // Pressing the same one again takes it back: one delete that only matches if it's this one
  const removed = await adminDb
    .from("chat_reactions")
    .delete()
    .eq("message_id", messageId)
    .eq("person_id", profile.id)
    .eq("kind", kind)
    .select("message_id");
  if (removed.error) {
    console.error("Saving a chat reaction failed:", removed.error.message);
    return TRY_AGAIN;
  }
  if (removed.data.length > 0) return done();

  // Adding or changing one: the same checks as sending a message there
  const standing = await postingState(profile);
  if (standing !== "ok") return standing === "paused" ? PAUSED_ERROR : TRY_AGAIN;
  if (message.conversationId) {
    const problem = await directSendProblem(profile, message.conversationId).catch(() => TRY_AGAIN);
    if (problem) return problem;
  }
  {
    const set = await adminDb
      .from("chat_reactions")
      .upsert({ message_id: messageId, person_id: profile.id, kind, created_at: new Date().toISOString() }, { onConflict: "message_id,person_id" });
    if (set.error) {
      console.error("Saving a chat reaction failed:", set.error.message);
      return TRY_AGAIN;
    }
  }
  // Tell the writer (Dec 12): emailed after this answers, so they never wait for it
  const writer = message.authorId;
  if (writer && writer !== profile.id) {
    const place = message.classId ? { classId: message.classId } : { conversationId: message.conversationId! };
    const origin = (await headers()).get("origin");
    after(() =>
      sendReactionAlert(place, writer, profile.id, origin).catch((err) => console.error("Reaction alerts failed:", String(err).slice(0, 200))),
    );
  }
  return done();
}
