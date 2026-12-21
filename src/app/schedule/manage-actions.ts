"use server";

import { revalidatePath } from "next/cache";
import { getActingAdmin } from "@/lib/admin";
import { supabase as adminDb } from "@/lib/clients";
import { checkGroupText } from "@/lib/group-edits";
import { isSessionKind, LOCATION_LIMIT, NOTE_LIMIT } from "@/lib/group-limits";
import { localToUtc } from "@/lib/local-dates";
import { localDay } from "@/lib/local-time";
import { cleanText, isUuid } from "@/lib/text";
import { isProjectField } from "@/lib/project-limits";
import { PROGRAM_DAY_LIMITS } from "@/lib/program-day-limits";

/**
 * Managing sessions on the Schedule (decided Nov 23; folded into the Schedule Nov 24): only admins
 * add, move or cancel Bright Path sessions,
 * typed in Eastern time. Facilitators and mentors keep editing a session's kind, place and
 * "This week" note on their group's page. "View as" is read-only. The place and note go through
 * the automatic check, like every other text.
 */

/** values: what was typed, sent back when a save is refused, so the form keeps it */
export type SessionFormState = { error: string | null; message: string | null; savedAt: number; values?: Record<string, string> };

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";
const ONLY_ADMINS = "Only admins can change the session dates.";

function refresh() {
  revalidatePath("/schedule");
  revalidatePath("/my-programs", "layout");
  for (const home of ["/student", "/parent", "/facilitator", "/mentor", "/admin"]) revalidatePath(home);
}

/** The start and end, from a date and two times typed in Eastern time; or why not */
function when(date: string, start: string, end: string): { startsAt: string; endsAt: string } | string {
  const startsAt = localToUtc(date, start);
  const endsAt = localToUtc(date, end);
  if (!startsAt || !endsAt) return "Please choose a real date, start time and end time.";
  if (Date.parse(endsAt) <= Date.parse(startsAt)) return "The end time needs to be after the start time.";
  // Today or later (a past date is usually a typo, and facilitators can't edit past sessions)
  if (date < localDay(new Date())) return "Please choose today or a later date.";
  return { startsAt, endsAt };
}

/** A new session, for one group or for every group at once (all groups share the Saturdays) */
export async function addSession(previous: SessionFormState, formData: FormData): Promise<SessionFormState> {
  const group = String(formData.get("group") ?? "");
  const date = String(formData.get("date") ?? "");
  const start = String(formData.get("start") ?? "");
  const end = String(formData.get("end") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const location = cleanText(formData.get("location")).replace(/\s+/g, " ");
  const notes = cleanText(formData.get("notes"));
  const fail = (error: string): SessionFormState => ({
    error,
    message: null,
    savedAt: previous.savedAt,
    values: { group, date, start, end, kind, location, notes },
  });

  const admin = await getActingAdmin();
  if (!admin) return fail(ONLY_ADMINS);
  if (group !== "all" && !isUuid(group)) return fail("Please choose a group, or All groups.");
  if (!isSessionKind(kind)) return fail("Please choose what kind of day it is.");
  const times = when(date, start, end);
  if (typeof times === "string") return fail(times);
  if (location.length > LOCATION_LIMIT) return fail(`The place needs to be ${LOCATION_LIMIT} characters or fewer.`);
  if (notes.length > NOTE_LIMIT) return fail(`The note needs to be ${NOTE_LIMIT.toLocaleString("en-US")} characters or fewer.`);

  // Career groups only: "All groups" never adds a session to a morning peer group (Dec 16)
  let groups = adminDb.from("classes").select("id, name").eq("kind", "career").order("name");
  if (group !== "all") groups = groups.eq("id", group);
  const { data: chosen, error: groupsError } = await groups;
  if (groupsError) {
    console.error("Loading groups for a new session failed:", groupsError.message);
    return fail(TRY_AGAIN);
  }
  if (!chosen?.length) return fail("That group isn't there any more. Please reload the page.");

  // Skip groups that already have a session at that time (adding the same Saturday twice)
  const { data: existing, error: existingError } = await adminDb
    .from("sessions")
    .select("class_id")
    .in("class_id", chosen.map((g) => g.id as string))
    .lt("starts_at", times.endsAt)
    .gt("ends_at", times.startsAt);
  if (existingError) {
    console.error("Checking for existing sessions failed:", existingError.message);
    return fail(TRY_AGAIN);
  }
  const taken = new Set((existing ?? []).map((s) => s.class_id as string));
  const adding = chosen.filter((g) => !taken.has(g.id as string));
  if (adding.length === 0) {
    return fail(chosen.length === 1 ? "That group already has a session then." : "Every group already has a session then.");
  }

  const where = group === "all" ? "all groups" : `group ${group}`;
  const problems = await Promise.all([
    checkGroupText(admin, location, `${where} new session place`, { addresses: true, links: true }),
    checkGroupText(admin, notes, `${where} new session note`, { links: true }),
  ]);
  const problem = problems.find((p) => p !== null);
  if (problem) return fail(problem);

  const { error } = await adminDb.from("sessions").insert(
    adding.map((g) => ({
      class_id: g.id,
      starts_at: times.startsAt,
      ends_at: times.endsAt,
      kind,
      location: location || null,
      notes: notes || null,
    })),
  );
  if (error) {
    console.error("Adding a session failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  const skipped = taken.size > 0 ? ` (${taken.size} already had a session then, so ${taken.size === 1 ? "it was" : "they were"} skipped)` : "";
  return {
    error: null,
    message:
      adding.length === 1 && group !== "all"
        ? `Added for ${adding[0].name}.`
        : `Added for ${adding.length === chosen.length ? "all " : ""}${adding.length} ${adding.length === 1 ? "group" : "groups"}${skipped}.`,
    savedAt: Date.now(),
  };
}

/** Move a session: a new date, start and end, in Eastern time */
export async function moveSession(previous: SessionFormState, formData: FormData): Promise<SessionFormState> {
  const sessionId = String(formData.get("sessionId") ?? "");
  const date = String(formData.get("date") ?? "");
  const start = String(formData.get("start") ?? "");
  const end = String(formData.get("end") ?? "");
  const fail = (error: string): SessionFormState => ({ error, message: null, savedAt: previous.savedAt, values: { date, start, end } });

  const admin = await getActingAdmin();
  if (!admin) return fail(ONLY_ADMINS);
  if (!isUuid(sessionId)) return fail(TRY_AGAIN);
  const times = when(date, start, end);
  if (typeof times === "string") return fail(times);

  // Not onto a time that overlaps another session of the same group
  const { data: session, error: sessionError } = await adminDb.from("sessions").select("class_id").eq("id", sessionId).maybeSingle();
  if (sessionError) {
    console.error("Loading a session failed:", sessionError.message);
    return fail(TRY_AGAIN);
  }
  if (!session) return fail("That session isn't there any more. Please reload the page.");
  const { data: clash, error: clashError } = await adminDb
    .from("sessions")
    .select("id")
    .eq("class_id", session.class_id as string)
    .lt("starts_at", times.endsAt)
    .gt("ends_at", times.startsAt)
    .neq("id", sessionId)
    .limit(1);
  if (clashError) {
    console.error("Checking for a session at the same time failed:", clashError.message);
    return fail(TRY_AGAIN);
  }
  if (clash?.length) return fail("This group already has a session at that time.");

  const { data, error } = await adminDb
    .from("sessions")
    .update({ starts_at: times.startsAt, ends_at: times.endsAt })
    .eq("id", sessionId)
    .select("id");
  if (error) {
    console.error("Moving a session failed:", error.message);
    return fail(TRY_AGAIN);
  }
  if (!data?.length) return fail("That session isn't there any more. Please reload the page.");
  refresh();
  return { error: null, message: "Moved.", savedAt: Date.now() };
}

/** Cancel (remove) a session. Returns null, or why it didn't work. */
export async function cancelSession(sessionId: string): Promise<string | null> {
  const admin = await getActingAdmin();
  if (!admin) return ONLY_ADMINS;
  if (!isUuid(sessionId)) return TRY_AGAIN;
  const { data, error } = await adminDb.from("sessions").delete().eq("id", sessionId).select("id");
  if (error) {
    console.error("Cancelling a session failed:", error.message);
    return TRY_AGAIN;
  }
  if (!data?.length) return "That session isn't there any more. Please reload the page.";
  refresh();
  return null;
}

/**
 * A Bright Path day's details (usually a Saturday): theme, session name, skill of the day, spotlight field and a
 * "good to know" note, the same for every group's session that day. Admins only; the text goes
 * through the automatic check like every other text. Empty boxes clear that detail.
 */
export async function saveProgramDay(previous: SessionFormState, formData: FormData): Promise<SessionFormState> {
  const day = String(formData.get("day") ?? "");
  const theme = cleanText(formData.get("theme")).replace(/\s+/g, " ");
  const sessionName = cleanText(formData.get("sessionName")).replace(/\s+/g, " ");
  const skill = cleanText(formData.get("skill")).replace(/\s+/g, " ");
  const spotlight = String(formData.get("spotlight") ?? "");
  const goodToKnow = cleanText(formData.get("goodToKnow"));
  const huddleDay = String(formData.get("huddleDay") ?? "").trim();
  const challenge = cleanText(formData.get("challenge")).replace(/\s+/g, " ");
  const fail = (error: string): SessionFormState => ({
    error,
    message: null,
    savedAt: previous.savedAt,
    values: { theme, sessionName, skill, spotlight, goodToKnow, huddleDay, challenge },
  });

  const admin = await getActingAdmin();
  if (!admin) return fail("Only admins can change a day's details.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || (spotlight !== "" && !isProjectField(spotlight))) return fail(TRY_AGAIN);
  if (theme.length > PROGRAM_DAY_LIMITS.theme) return fail(`Please keep the theme to ${PROGRAM_DAY_LIMITS.theme} characters.`);
  if (sessionName.length > PROGRAM_DAY_LIMITS.sessionName) {
    return fail(`Please keep the session name to ${PROGRAM_DAY_LIMITS.sessionName} characters.`);
  }
  if (skill.length > PROGRAM_DAY_LIMITS.skill) return fail(`Please keep the skill to ${PROGRAM_DAY_LIMITS.skill} characters.`);
  // The huddle is the week before the Saturday (Dec 15): a real date, before the day itself
  const realDate = (d: string) => {
    const t = new Date(`${d}T00:00:00Z`);
    return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
  };
  if (huddleDay !== "" && (!realDate(huddleDay) || huddleDay >= day)) {
    return fail("Please pick a huddle date before the Saturday itself, or leave it empty.");
  }
  if (challenge.length > PROGRAM_DAY_LIMITS.challenge) {
    return fail(`Please keep the Capstone Challenge to ${PROGRAM_DAY_LIMITS.challenge} characters.`);
  }
  if (goodToKnow.length > PROGRAM_DAY_LIMITS.goodToKnow) {
    return fail(`Please keep "Good to know" to ${PROGRAM_DAY_LIMITS.goodToKnow} characters.`);
  }

  const where = `all groups program day ${day}`;
  const problems = await Promise.all([
    checkGroupText(admin, theme, `${where} theme`, {}),
    checkGroupText(admin, sessionName, `${where} session name`, {}),
    checkGroupText(admin, challenge, `${where} capstone challenge`, {}),
    checkGroupText(admin, skill, `${where} skill`, {}),
    checkGroupText(admin, goodToKnow, `${where} good to know`, { addresses: true, links: true }),
  ]);
  const problem = problems.find((p) => p !== null);
  if (problem) return fail(problem);

  const { error } = await adminDb.from("program_days").upsert(
    {
      day,
      theme: theme || null,
      session_name: sessionName || null,
      skill: skill || null,
      spotlight: spotlight || null,
      good_to_know: goodToKnow || null,
      huddle_day: huddleDay || null,
      challenge: challenge || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "day" },
  );
  if (error) {
    console.error("Saving a program day failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Saved for every group.", savedAt: Date.now() };
}
