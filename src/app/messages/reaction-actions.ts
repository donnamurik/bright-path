"use server";

import { revalidatePath } from "next/cache";
import { nudge } from "@/lib/live";
import { after } from "next/server";
import { supabase as adminDb } from "@/lib/clients";
import { getCurrentProfile } from "@/lib/roles";
import { isUuid } from "@/lib/text";
import { isNoticeReaction, type NoticeReaction } from "@/lib/parent-notice-limits";

export type NoticeReactionState = { error: string | null; reaction: NoticeReaction | null };

/**
 * A parent reacts to a staff message they received (Dec 10), or takes their reaction back
 * by pressing the same one again. Only parents, never while an admin uses "View as", and only on
 * their own row (a message that wasn't sent to their changes nothing).
 */
export async function reactToNotice(previous: NoticeReactionState, formData: FormData): Promise<NoticeReactionState> {
  const me = await getCurrentProfile();
  if (!me?.profile || me.profile.role !== "parent" || me.viewingAs) {
    return { ...previous, error: "Only parents can react to messages." };
  }
  const noticeId = formData.get("noticeId");
  const kind = formData.get("kind");
  if (!isUuid(noticeId) || !isNoticeReaction(kind)) {
    return { ...previous, error: "Something went wrong. Please try again." };
  }

  const failed = { ...previous, error: "Your reaction couldn't be saved. Please try again in a minute." };

  // Pressing the same one again takes it back: one update that only matches if it's set to this
  const removed = await adminDb
    .from("parent_notice_recipients")
    .update({ reaction: null, reacted_at: null })
    .eq("notice_id", noticeId)
    .eq("parent_id", me.profile.id)
    .eq("reaction", kind)
    .select("notice_id");
  if (removed.error) {
    console.error("Saving a parent's reaction failed:", removed.error.message);
    return failed;
  }
  let next: NoticeReaction | null = null;
  if (removed.data.length === 0) {
    const now = new Date().toISOString();
    const set = await adminDb
      .from("parent_notice_recipients")
      .update({ reaction: kind, reacted_at: now })
      .eq("notice_id", noticeId)
      .eq("parent_id", me.profile.id)
      .select("notice_id, seen_at");
    if (set.error) {
      console.error("Saving a parent's reaction failed:", set.error.message);
      return failed;
    }
    if (set.data.length === 0) return failed; // not a message sent to them
    // Reacting means they saw it (from the home page, they see its title): count it in "Seen by"
    if (!set.data[0].seen_at) {
      const seen = await adminDb
        .from("parent_notice_recipients")
        .update({ seen_at: now })
        .eq("notice_id", noticeId)
        .eq("parent_id", me.profile.id)
        .is("seen_at", null);
      if (seen.error) console.error("Marking a parent message seen failed:", seen.error.message);
    }
    next = kind;
  }
  revalidatePath("/messages");
  revalidatePath("/parent");
  revalidatePath("/messages/parents/sent");
  // Live updates: staff's open Sent page shows the reaction
  after(() => nudge([{ parentsSent: true }]));
  return { error: null, reaction: next };
}
