"use server";

import { revalidatePath } from "next/cache";
import { getActingAdmin } from "@/lib/admin";
import { supabase as adminDb } from "@/lib/clients";
import { checkGroupText } from "@/lib/group-edits";
import { cleanText, isUuid } from "@/lib/text";
import { PEER_NAME_LIMIT } from "@/lib/peer-group-limits";

/**
 * Morning peer groups (Dec 16), admins only ("View as" is read-only): make a group, pick its peer
 * leader, and add or take out students. A student is in one peer group at a time. The peer leader is
 * one of the group's students (they're still a participant).
 */

/** values: what was typed, sent back when a save is refused, so the form keeps it */
export type PeerFormState = { error: string | null; message: string | null; savedAt: number; values?: Record<string, string> };

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";
const ONLY_ADMINS = "Only admins can change peer groups.";

function refresh() {
  revalidatePath("/admin/peer-groups");
  revalidatePath("/my-programs", "layout");
  revalidatePath("/messages");
}

/** Is this a peer group? */
async function isPeerGroup(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { data } = await adminDb.from("classes").select("kind").eq("id", id).maybeSingle();
  return data?.kind === "peer";
}

/** The peer group a student is in now, if any (a student is in one at a time) */
async function peerGroupOf(studentId: string): Promise<{ id: string; name: string } | null | "error"> {
  const { data, error } = await adminDb
    .from("enrollments")
    .select("class_id, classes!inner(name, kind)")
    .eq("student_id", studentId)
    .eq("classes.kind", "peer")
    .limit(1);
  if (error) {
    console.error("Loading a student's peer group failed:", error.message);
    return "error";
  }
  const row = data?.[0] as unknown as { class_id: string; classes: { name: string } } | undefined;
  return row ? { id: row.class_id, name: row.classes.name } : null;
}

/** A new peer group, by name (goes through the automatic check like other group text) */
export async function createPeerGroup(previous: PeerFormState, formData: FormData): Promise<PeerFormState> {
  const name = cleanText(formData.get("name")).replace(/\s+/g, " ");
  const fail = (error: string): PeerFormState => ({ error, message: null, savedAt: previous.savedAt });
  const admin = await getActingAdmin();
  if (!admin) return fail(ONLY_ADMINS);
  if (!name) return fail("Please give the group a name, like “Morning Group A.”");
  if (name.length > PEER_NAME_LIMIT) return fail(`Please keep the name to ${PEER_NAME_LIMIT} characters.`);
  const problem = await checkGroupText(admin, name, "peer group name", {});
  if (problem) return fail(problem);
  const { error } = await adminDb.from("classes").insert({ name, kind: "peer" });
  if (error) {
    console.error("Making a peer group failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: `Made “${name}.” Now pick its peer leader and add its students.`, savedAt: Date.now() };
}

/** Its peer leader: a student with the Peer Leader tag, who becomes one of its students too */
export async function setPeerLeader(previous: PeerFormState, formData: FormData): Promise<PeerFormState> {
  const groupId = String(formData.get("group") ?? "");
  const leaderId = String(formData.get("leader") ?? "");
  const fail = (error: string): PeerFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isPeerGroup(groupId)) || (leaderId !== "" && !isUuid(leaderId))) return fail(TRY_AGAIN);

  if (leaderId !== "") {
    const { data: student } = await adminDb.from("profiles").select("is_peer_leader").eq("id", leaderId).eq("role", "student").maybeSingle();
    if (!student?.is_peer_leader) return fail("Only a student with the Peer Leader tag can lead a group. Tick it on the People page first.");
    const now = await peerGroupOf(leaderId);
    if (now === "error") return fail(TRY_AGAIN);
    if (now && now.id !== groupId) return fail(`They're already in “${now.name}.” Take them out of that group first.`);
    const { data: leading } = await adminDb.from("classes").select("name").eq("kind", "peer").eq("leader_id", leaderId).neq("id", groupId).limit(1);
    if (leading?.length) return fail(`They already lead “${leading[0].name as string}.”`);
    if (!now) {
      const { error } = await adminDb.from("enrollments").insert({ class_id: groupId, student_id: leaderId });
      if (error) {
        if (error.code === "23505") return fail("They're already in a peer group. Please reload the page.");
        console.error("Adding a peer leader to their group failed:", error.message);
        return fail(TRY_AGAIN);
      }
    }
    const { error } = await adminDb.from("classes").update({ leader_id: leaderId }).eq("id", groupId).eq("kind", "peer");
    if (error) {
      console.error("Setting a peer leader failed:", error.message);
      // Undo adding them, so a failed save changes nothing
      if (!now) await adminDb.from("enrollments").delete().eq("class_id", groupId).eq("student_id", leaderId);
      return fail(TRY_AGAIN);
    }
  } else {
    const { error } = await adminDb.from("classes").update({ leader_id: null }).eq("id", groupId).eq("kind", "peer");
    if (error) {
      console.error("Clearing a peer leader failed:", error.message);
      return fail(TRY_AGAIN);
    }
  }
  refresh();
  return { error: null, message: leaderId ? "Peer leader saved." : "This group has no peer leader now.", savedAt: Date.now() };
}

/** A student joins the group (one peer group at a time) */
export async function addToPeerGroup(previous: PeerFormState, formData: FormData): Promise<PeerFormState> {
  const groupId = String(formData.get("group") ?? "");
  const studentId = String(formData.get("student") ?? "");
  const fail = (error: string): PeerFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isPeerGroup(groupId))) return fail(TRY_AGAIN);
  if (!isUuid(studentId)) return fail("Please choose a student to add.");
  const { data: student } = await adminDb.from("profiles").select("id").eq("id", studentId).eq("role", "student").maybeSingle();
  if (!student) return fail("That student isn't there any more. Please reload the page.");
  const now = await peerGroupOf(studentId);
  if (now === "error") return fail(TRY_AGAIN);
  if (now) return fail(now.id === groupId ? "They're already in this group." : `They're already in “${now.name}.” Take them out of that group first.`);
  const { error } = await adminDb.from("enrollments").insert({ class_id: groupId, student_id: studentId });
  if (error) {
    // The database refuses a second peer group (someone else added them a moment ago)
    if (error.code === "23505") return fail("They're already in a peer group. Please reload the page.");
    console.error("Adding a student to a peer group failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Added.", savedAt: Date.now() };
}

/** A student leaves the group. Their chat messages stay, like any group chat; they just can't open it any more. */
export async function removeFromPeerGroup(previous: PeerFormState, formData: FormData): Promise<PeerFormState> {
  const groupId = String(formData.get("group") ?? "");
  const studentId = String(formData.get("student") ?? "");
  const fail = (error: string): PeerFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isPeerGroup(groupId)) || !isUuid(studentId)) return fail(TRY_AGAIN);
  const { error } = await adminDb.from("enrollments").delete().eq("class_id", groupId).eq("student_id", studentId);
  if (error) {
    console.error("Taking a student out of a peer group failed:", error.message);
    return fail(TRY_AGAIN);
  }
  // If they led it, the group has no peer leader now
  const { error: leaderError } = await adminDb.from("classes").update({ leader_id: null }).eq("id", groupId).eq("leader_id", studentId);
  if (leaderError) {
    console.error("Clearing a removed peer leader failed:", leaderError.message);
    refresh();
    return fail("They were taken out, but the group still names them as its peer leader. Please pick another peer leader or choose \u201cNo peer leader yet.\u201d");
  }
  refresh();
  return { error: null, message: "Taken out of the group.", savedAt: Date.now() };
}

/** A new name for a peer group (goes through the automatic check like other group text) */
export async function renamePeerGroup(previous: PeerFormState, formData: FormData): Promise<PeerFormState> {
  const groupId = String(formData.get("group") ?? "");
  const name = cleanText(formData.get("name")).replace(/\s+/g, " ");
  const fail = (error: string): PeerFormState => ({ error, message: null, savedAt: previous.savedAt, values: { name } });
  const admin = await getActingAdmin();
  if (!admin) return fail(ONLY_ADMINS);
  if (!(await isPeerGroup(groupId))) return fail(TRY_AGAIN);
  if (!name) return fail("Please give the group a name, like \u201cMorning Group A.\u201d");
  if (name.length > PEER_NAME_LIMIT) return fail(`Please keep the name to ${PEER_NAME_LIMIT} characters.`);
  const problem = await checkGroupText(admin, name, "peer group name", {});
  if (problem) return fail(problem);
  const { error } = await adminDb.from("classes").update({ name }).eq("id", groupId).eq("kind", "peer");
  if (error) {
    console.error("Renaming a peer group failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Renamed.", savedAt: Date.now() };
}
