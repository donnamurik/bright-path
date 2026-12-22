"use server";

import { revalidatePath } from "next/cache";
import { getActingAdmin } from "@/lib/admin";
import { supabase as adminDb } from "@/lib/clients";
import { isMentorKind, isTier } from "@/lib/people-labels";
import { isUuid } from "@/lib/text";
import { deletePerson } from "@/lib/data-cleanup";

/**
 * The admin People page (decided Nov 24): only admins set a student's tier
 * and a mentor's kind, training and "Current Bright Path participant". The database's guard does
 * the same (nobody else can change these, not even for themselves). "View as" is read-only.
 */

export type PersonFormState = { error: string | null; message: string | null; savedAt: number };

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";
const ONLY_ADMINS = "Only admins can change these settings.";

// Only this page: the other pages read these settings fresh on every visit. (Refreshing every
// page slowed the whole app down while it rebuilt, from earlier checks.)
function refresh() {
  revalidatePath("/admin/people");
}

/** A student's tier (9th–10th or 11th–12th; empty: not set yet) and the Peer Leader tag */
export async function saveStudent(previous: PersonFormState, formData: FormData): Promise<PersonFormState> {
  const id = String(formData.get("id") ?? "");
  const tier = String(formData.get("tier") ?? "");
  const peerLeader = formData.get("peerLeader") === "on";
  // Photo permission (Dec 9): from the organization's media release, until the consent form or the sign-up system supplies it
  const photos = formData.get("photoPermission") === "on";
  const fail = (error: string): PersonFormState => ({ error, message: null, savedAt: previous.savedAt });

  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!isUuid(id) || (tier !== "" && !isTier(tier))) return fail(TRY_AGAIN);

  // Only if nobody changed their settings since this page was opened (two admins at once), the
  // same as saveMentor: otherwise an old page could quietly undo another admin's Peer Leader tick
  const was = String(formData.get("was") ?? "");
  const { data: current, error: currentError } = await adminDb
    .from("profiles")
    .select("tier, is_peer_leader, photo_permission")
    .eq("id", id)
    .eq("role", "student")
    .maybeSingle();
  if (currentError) {
    console.error("Loading a student's settings failed:", currentError.message);
    return fail(TRY_AGAIN);
  }
  if (!current) return fail("That person isn't there any more. Please reload the page.");
  if (`${current.tier ?? ""}|${current.is_peer_leader}|${current.photo_permission}` !== was) {
    return fail("Another admin changed their settings since you opened this page, so nothing was saved. Please reload the page.");
  }

  const { data, error } = await adminDb
    .from("profiles")
    .update({ tier: tier || null, is_peer_leader: peerLeader, photo_permission: photos })
    .eq("id", id)
    .eq("role", "student")
    .select("id");
  if (error) {
    console.error("Saving a student's settings failed:", error.message);
    return fail(TRY_AGAIN);
  }
  if (!data?.length) return fail("That person isn't there any more. Please reload the page.");
  // No longer a peer leader (Dec 16): a peer group they led has no peer leader now. They stay one of its students.
  if (!peerLeader && current.is_peer_leader) {
    const { error: leadError } = await adminDb.from("classes").update({ leader_id: null }).eq("kind", "peer").eq("leader_id", id);
    if (leadError) {
      console.error("Clearing an old peer leader failed:", leadError.message);
      refresh();
      return fail("Saved, but their peer group still names them as its leader. Please change it on the Peer Groups page.");
    }
    revalidatePath("/admin/peer-groups");
  }
  refresh();
  return { error: null, message: "Saved.", savedAt: Date.now() };
}

/**
 * A mentor's kind, the two clearance steps (screening, and the training certificate)
 * and "Current Bright Path participant". The database works out "cleared" from the two steps.
 */
export async function saveMentor(previous: PersonFormState, formData: FormData): Promise<PersonFormState> {
  const id = String(formData.get("id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const screening = formData.get("screening") === "on";
  const certificate = formData.get("certificate") === "on";
  const participant = formData.get("participant") === "on";
  const fail = (error: string): PersonFormState => ({ error, message: null, savedAt: previous.savedAt });

  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!isUuid(id) || (kind !== "" && !isMentorKind(kind))) return fail(TRY_AGAIN);

  // Only if nobody changed this mentor's settings since this page was opened (two admins at
  // once): otherwise an old page could quietly undo another admin's change, such as training
  const was = String(formData.get("was") ?? "");
  const { data: current, error: currentError } = await adminDb
    .from("profiles")
    .select("mentor_kind, screening_complete, certificate_received, is_participant")
    .eq("id", id)
    .eq("role", "mentor")
    .maybeSingle();
  if (currentError) {
    console.error("Loading a mentor's settings failed:", currentError.message);
    return fail(TRY_AGAIN);
  }
  if (!current) return fail("That person isn't there any more. Please reload the page.");
  const now = `${current.mentor_kind ?? ""}|${current.screening_complete}|${current.certificate_received}|${current.is_participant}`;
  if (now !== was) {
    return fail("Another admin changed this mentor's settings since you opened this page, so nothing was saved. Please reload the page.");
  }

  // A kind change clears the screening step, so an admin checks it again (code review, Nov 25).
  // Since the step is the affidavit for both kinds; this stricter rule stays until the
  // the program director confirms the steps
  const kindChanged = (current.mentor_kind ?? "") !== kind && current.mentor_kind !== null;
  const screened = kindChanged ? false : screening;

  const { data, error } = await adminDb
    .from("profiles")
    .update({
      mentor_kind: kind || null,
      screening_complete: screened,
      certificate_received: certificate,
      is_participant: participant,
    })
    .eq("id", id)
    .eq("role", "mentor")
    .select("id");
  if (error) {
    console.error("Saving a mentor's settings failed:", error.message);
    return fail(TRY_AGAIN);
  }
  if (!data?.length) return fail("That person isn't there any more. Please reload the page.");
  refresh();
  return {
    error: null,
    message: kindChanged
      ? "Saved. The kind of mentor changed, so the screening step was cleared: tick it again once it's done. Until then, this mentor sees no students."
      : screened && certificate
        ? "Saved. This mentor is cleared."
        : "Saved. Until both clearance steps are ticked, this mentor sees no students and can't contact them.",
    savedAt: Date.now(),
  };
}

export type DeleteState = { error: string | null; message: string | null; savedAt: number };

/**
 * Delete this account: everything about the person goes, in one step.
 * Admins only, not in "View as" (getActingAdmin). The admin types the person's full name to confirm.
 * Refused for admin accounts, and while a safety concern involving them is open (staff handle it
 * first, and may need to report it outside the organization).
 */
export async function deleteAccount(previous: DeleteState, formData: FormData): Promise<DeleteState> {
  const id = String(formData.get("person") ?? "");
  const typed = String(formData.get("confirm") ?? "").replace(/\s+/g, " ").trim();
  const fail = (error: string): DeleteState => ({ error, message: null, savedAt: previous.savedAt });

  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!isUuid(id)) return fail("Please choose the account to delete.");
  const { data: person, error } = await adminDb.from("profiles").select("first_name, last_name, role").eq("id", id).maybeSingle();
  if (error) {
    console.error("Loading an account to delete failed:", error.message);
    return fail(TRY_AGAIN);
  }
  if (!person) return fail("That person isn't there any more. Please reload the page.");
  if (person.role === "admin") return fail("Admin accounts can't be deleted here.");
  const fullName = `${person.first_name} ${person.last_name}`.replace(/\s+/g, " ").trim();
  if (typed.toLowerCase() !== fullName.toLowerCase()) return fail(`To confirm, type their full name exactly: ${fullName}`);

  const result = await deletePerson(id);
  if (!result.ok) {
    if (result.reason === "open_safety") {
      return fail("This person is part of a safety concern that staff haven't handled yet. Please handle it on Review first, then delete the account.");
    }
    if (result.reason === "not_found") return fail("That person isn't there any more. Please reload the page.");
    if (result.reason === "admin") return fail("Admin accounts can't be deleted here.");
    return fail(TRY_AGAIN);
  }
  revalidatePath("/admin/people");
  if (result.leftovers) {
    return {
      error: null,
      message: `Deleted ${fullName}'s account and everything in the app. Their login or some photo files couldn't be removed, so please tell whoever looks after the app (the server log has the details).`,
      savedAt: Date.now(),
    };
  }
  return { error: null, message: `Deleted. ${fullName}'s account and everything in it are gone.`, savedAt: Date.now() };
}
