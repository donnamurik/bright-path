"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { REASONS } from "@/lib/moderation";
import {
  ALL_PORTFOLIO_KEYS,
  isStage,
  isValue,
  MISSION_LIMIT,
  NOTE_LIMIT,
  ROADMAP_LIMIT,
  VALUES_MAX,
  WHEEL_AREAS,
} from "@/lib/my-path-data";
import { checkPrivateText } from "@/lib/private-check";
import { CAREER_FIELDS } from "@/lib/profile-fields";
import { getEditor, type Profile } from "@/lib/roles";
import { cleanText } from "@/lib/text";
import { createClient } from "@/lib/supabase/server";

/**
 * Saving My Path: only the student themselves, for their own My Path ("View as" is read
 * only). Saved with the secret key after these checks. Private text is never refused for
 * unkind words or contact details (only they see it). After it's saved, text they CHANGED is
 * checked for safety signals (checkPrivateText): a signal alerts staff once, and they see the
 * support message. (Saving first, and checking only changed text, means no alert for text that
 * wasn't saved, and no repeat alerts when they save something else. From the code review.)
 */

/** values: what they chose or typed, sent back when a save is refused, so the form keeps it */
export type PathFormState = { error: string | null; message: string | null; savedAt: number; values?: Record<string, string> };

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";
const FIELDS = new Set<string>(CAREER_FIELDS.filter((f) => f.value !== "not_sure").map((f) => f.value));

/** The student saving, or why not */
async function student(): Promise<Profile | string> {
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  if (editor.profile.role !== "student") return "My Path is for students in Bright Path.";
  return editor.profile;
}

/** Their saved My Path row, to compare against (null if they haven't started, undefined if it couldn't load) */
async function currentPath(profile: Profile): Promise<Record<string, unknown> | null | undefined> {
  const { data, error } = await adminDb.from("my_path").select("*").eq("student_id", profile.id).maybeSingle();
  if (error) {
    console.error("Loading My Path failed:", error.message);
    return undefined;
  }
  return data;
}

async function upsertPath(profile: Profile, fields: Record<string, unknown>): Promise<string | null> {
  const { error } = await adminDb
    .from("my_path")
    .upsert({ student_id: profile.id, ...fields, updated_at: new Date().toISOString() }, { onConflict: "student_id" });
  if (error) {
    console.error("Saving My Path failed:", error.message);
    return TRY_AGAIN;
  }
  revalidatePath("/my-path");
  revalidatePath("/student"); // their home shows their portfolio count and first choice
  return null;
}

/** After saving: checks the texts they changed; true if any had a safety signal */
async function checkChanged(profile: Profile, changes: { text: string; was: unknown; where: string }[]): Promise<boolean> {
  const changed = changes.filter((c) => c.text && c.text !== ((c.was as string | null) ?? ""));
  const results = await Promise.all(changed.map((c) => checkPrivateText(profile, c.text, c.where)));
  return results.some(Boolean);
}

/** Saved, plus the support message if something they wrote had a safety signal */
function saved(safety: boolean): PathFormState {
  return { error: null, message: safety ? `Saved. ${REASONS.safety}` : "Saved.", savedAt: Date.now() };
}

/** My Direction: first and second cluster choice, and their stage (Discovering, Focusing or Going Deeper) */
export async function saveDirection(previous: PathFormState, formData: FormData): Promise<PathFormState> {
  const first = String(formData.get("first") ?? "");
  const second = String(formData.get("second") ?? "");
  const stage = String(formData.get("stage") ?? "");
  const fail = (error: string): PathFormState => ({ error, message: null, savedAt: previous.savedAt, values: { first, second, stage } });
  const profile = await student();
  if (typeof profile === "string") return fail(profile);
  if ((first && !FIELDS.has(first)) || (second && !FIELDS.has(second)) || (stage && !isStage(stage))) return fail(TRY_AGAIN);
  if (first && first === second) return fail("Please choose two different clusters, or leave the second one empty.");
  const error = await upsertPath(profile, { first_choice: first || null, second_choice: second || null, stage: stage || null });
  return error ? fail(error) : saved(false);
}

/** The career wheel: the areas that interest them (any number, up to the whole wheel) */
export async function saveInterests(previous: PathFormState, formData: FormData): Promise<PathFormState> {
  const areas = [...new Set(formData.getAll("area").map(String))];
  const fail = (error: string): PathFormState => ({ error, message: null, savedAt: previous.savedAt, values: { areas: areas.join("|") } });
  const profile = await student();
  if (typeof profile === "string") return fail(profile);
  if (areas.some((a) => !WHEEL_AREAS.has(a))) return fail(TRY_AGAIN);
  const error = await upsertPath(profile, { interests: areas });
  return error ? fail(error) : saved(false);
}

/** My Roadmap: now, near future, longer term */
export async function saveRoadmap(previous: PathFormState, formData: FormData): Promise<PathFormState> {
  const now = cleanText(formData.get("now"));
  const near = cleanText(formData.get("near"));
  const later = cleanText(formData.get("later"));
  const fail = (error: string): PathFormState => ({ error, message: null, savedAt: previous.savedAt, values: { now, near, later } });
  const profile = await student();
  if (typeof profile === "string") return fail(profile);
  if ([now, near, later].some((t) => t.length > ROADMAP_LIMIT)) return fail(`Each box can hold ${ROADMAP_LIMIT} characters.`);
  const before = await currentPath(profile);
  if (before === undefined) return fail(TRY_AGAIN);
  const error = await upsertPath(profile, { roadmap_now: now || null, roadmap_near: near || null, roadmap_later: later || null });
  if (error) return fail(error);
  const safety = await checkChanged(profile, [
    { text: now, was: before?.roadmap_now, where: "my path roadmap" },
    { text: near, was: before?.roadmap_near, where: "my path roadmap" },
    { text: later, was: before?.roadmap_later, where: "my path roadmap" },
  ]);
  return saved(safety);
}

/** Values and Mission: their top 3 values and their mission statement */
export async function saveValues(previous: PathFormState, formData: FormData): Promise<PathFormState> {
  const values = [...new Set(formData.getAll("value").map(String))];
  const mission = cleanText(formData.get("mission"));
  const fail = (error: string): PathFormState => ({
    error,
    message: null,
    savedAt: previous.savedAt,
    values: { mission, chosen: values.join("|") },
  });
  const profile = await student();
  if (typeof profile === "string") return fail(profile);
  if (values.some((v) => !isValue(v))) return fail(TRY_AGAIN);
  if (values.length > VALUES_MAX) return fail(`Please choose up to ${VALUES_MAX} values.`);
  if (mission.length > MISSION_LIMIT) return fail(`Your mission statement can be up to ${MISSION_LIMIT.toLocaleString("en-US")} characters.`);
  const before = await currentPath(profile);
  if (before === undefined) return fail(TRY_AGAIN);
  const error = await upsertPath(profile, { values_chosen: values, mission: mission || null });
  if (error) return fail(error);
  const safety = await checkChanged(profile, [{ text: mission, was: before?.mission, where: "my path mission" }]);
  return saved(safety);
}

/** One portfolio item: done or not, and an optional private note */
export async function saveItem(previous: PathFormState, formData: FormData): Promise<PathFormState> {
  const key = String(formData.get("key") ?? "");
  const done = formData.get("done") === "on";
  const note = cleanText(formData.get("note"));
  const fail = (error: string): PathFormState => ({
    error,
    message: null,
    savedAt: previous.savedAt,
    values: { note, done: done ? "on" : "" },
  });
  const profile = await student();
  if (typeof profile === "string") return fail(profile);
  if (!ALL_PORTFOLIO_KEYS.has(key)) return fail(TRY_AGAIN);
  if (note.length > NOTE_LIMIT) return fail(`Notes can be up to ${NOTE_LIMIT} characters.`);

  const { data: before, error: beforeError } = await adminDb
    .from("portfolio_items")
    .select("done_at, note")
    .eq("student_id", profile.id)
    .eq("item_key", key)
    .maybeSingle();
  if (beforeError) {
    console.error("Loading a portfolio item failed:", beforeError.message);
    return fail(TRY_AGAIN);
  }
  // Keep the date they first finished it (editing the note later doesn't change it)
  const doneAt = done ? ((before?.done_at as string | null) ?? new Date().toISOString()) : null;
  const { error } = await adminDb.from("portfolio_items").upsert(
    { student_id: profile.id, item_key: key, done_at: doneAt, note: note || null, updated_at: new Date().toISOString() },
    { onConflict: "student_id,item_key" },
  );
  if (error) {
    console.error("Saving a portfolio item failed:", error.message);
    return fail(TRY_AGAIN);
  }
  revalidatePath("/my-path");
  revalidatePath("/student"); // their home shows their portfolio count and first choice
  const safety = await checkChanged(profile, [{ text: note, was: before?.note, where: `my path portfolio ${key}` }]);
  return saved(safety);
}

/**
 * Badges: their choice to show their badges on their profile. A badge means they
 * attended, so it's off unless they turn it on. Saved through their own login (the database rules
 * let their change only their own row; show_badges isn't a locked column).
 */
export async function saveShowBadges(previous: PathFormState, formData: FormData): Promise<PathFormState> {
  const show = formData.get("show") === "on";
  const fail = (error: string): PathFormState => ({ error, message: null, savedAt: previous.savedAt, values: { show: show ? "on" : "" } });
  const profile = await student();
  if (typeof profile === "string") return fail(profile);
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ show_badges: show }).eq("id", profile.id);
  if (error) {
    console.error("Saving the badges choice failed:", error.message);
    return fail(TRY_AGAIN);
  }
  revalidatePath("/my-path");
  revalidatePath(`/people/${profile.id}`);
  return {
    error: null,
    message: show ? "Saved. Your badges show on your profile." : "Saved. Only you and the Bright Path staff can see your badges.",
    savedAt: Date.now(),
  };
}

/**
 * Who sees their path: three switches, all off until they turn them on.
 *  - onProfile: their stage, career choices and interests on their profile (people who can already
 *    see their profile). Staff always see these, for mentor matching.
 *  - sharePath: their roadmap, values and mission, with their staff and their cleared mentor
 *  - sharePortfolio: their portfolio, with their staff and their cleared mentor
 * Never parents for the last two. Saved with the secret key on their own row only.
 */
export async function saveSharing(previous: PathFormState, formData: FormData): Promise<PathFormState> {
  const onProfile = formData.get("onProfile") === "on";
  const sharePath = formData.get("sharePath") === "on";
  const sharePortfolio = formData.get("sharePortfolio") === "on";
  const values = { onProfile: onProfile ? "on" : "", sharePath: sharePath ? "on" : "", sharePortfolio: sharePortfolio ? "on" : "" };
  const fail = (error: string): PathFormState => ({ error, message: null, savedAt: previous.savedAt, values });
  const profile = await student();
  if (typeof profile === "string") return fail(profile);
  const { error } = await adminDb
    .from("my_path")
    .upsert(
      { student_id: profile.id, show_on_profile: onProfile, share_path: sharePath, share_portfolio: sharePortfolio, updated_at: new Date().toISOString() },
      { onConflict: "student_id" },
    );
  if (error) {
    console.error("Saving the sharing choices failed:", error.message);
    return fail(TRY_AGAIN);
  }
  revalidatePath("/my-path");
  revalidatePath(`/people/${profile.id}`);
  revalidatePath("/my-students");
  return { error: null, message: "Saved. Your sharing choices are up to date.", savedAt: Date.now(), values };
}
