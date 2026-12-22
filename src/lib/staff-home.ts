import { supabase as adminDb } from "@/lib/clients";
import type { Profile } from "@/lib/roles";
import { myChildren } from "@/lib/connections";
import { getNewsFor, type NewsPost } from "@/lib/news";
import { sentNotices, type SentNotice } from "@/lib/parent-notices";
import { getSeasonDays } from "@/lib/program-days";
import { localDay } from "@/lib/local-time";
import { cards, groupFields, type Person } from "@/lib/groups";

/*
 * Data for the facilitator, mentor, parent and admin home pages (uniform home pages, Dec 7).
 * Each part loads on its own and is left out (null) if it fails, so one slow or broken part never
 * blanks the page. Only what the app really has: no made-up numbers. Server only.
 */

/** A parent's first child (by first name), and how many children are linked. null: none or it failed. */
export async function getFirstChild(
  parentId: string,
): Promise<{ id: string; first_name: string; last_name: string; nickname: string | null; children: number } | null> {
  const ids = await myChildren(parentId);
  if (ids.length === 0) return null;
  const { data, error } = await adminDb
    .from("profiles")
    .select("id, first_name, last_name, nickname")
    .in("id", ids)
    .eq("role", "student")
    .order("first_name");
  if (error) {
    console.error("Loading a parent's child failed:", error.message);
    return null;
  }
  // Counted the same way as the My Child page: linked students only (from the code review)
  const rows = (data ?? []) as { id: string; first_name: string; last_name: string; nickname: string | null }[];
  return rows[0] ? { ...rows[0], children: rows.length } : null;
}

/** The newest News post this person can see, or null */
export async function getNewestNews(profile: Profile): Promise<NewsPost | null> {
  try {
    return (await getNewsFor(profile))[0] ?? null;
  } catch {
    return null;
  }
}

/** The newest message this facilitator or admin sent to parents (or one to their groups' parents), with "Seen by" */
export async function getNewestSentNotice(profile: Profile): Promise<SentNotice | null> {
  try {
    return (await sentNotices(profile, 1))[0] ?? null;
  } catch {
    return null;
  }
}

/** One line for each admin tool tile. Any part that can't load is null (the tile shows no line). */
export type AdminToolStats = {
  students: number | null;
  mentors: number | null;
  /** Mentors waiting for clearance (not both steps ticked): a red-dot flag on People */
  mentorsWaiting: number | null;
  lastNewsAt: string | null;
  /** Texts and emails in the last 30 days (every one the app tried to send, delivered or not) */
  sentLast30Days: number | null;
  /** How many of the program's links are set (Bright Path Links and the Slack and WhatsApp links) */
  linksSet: number | null;
  linksTotal: number;
  demoAccounts: number | null;
};

async function count(query: PromiseLike<{ count: number | null; error: { message: string } | null }>, what: string): Promise<number | null> {
  const { count: n, error } = await query;
  if (error) {
    console.error(`Counting ${what} failed:`, error.message);
    return null;
  }
  return n ?? 0;
}

export async function getAdminToolStats(): Promise<AdminToolStats> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const head = { count: "exact" as const, head: true };
  const [students, mentors, mentorsWaiting, news, sent, programLinks, chatLinks, demo] = await Promise.all([
    count(adminDb.from("profiles").select("id", head).eq("role", "student"), "students"),
    count(adminDb.from("profiles").select("id", head).eq("role", "mentor"), "mentors"),
    count(adminDb.from("profiles").select("id", head).eq("role", "mentor").eq("training_complete", false), "mentors waiting"),
    adminDb.from("news").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    count(adminDb.from("messages").select("id", head).gte("created_at", since), "messages sent"),
    adminDb.from("program_links").select("signup_url, site_url, mentor_apply_url").maybeSingle(),
    adminDb.from("program_chat_links").select("slack_url, whatsapp_url").maybeSingle(),
    count(adminDb.from("profiles").select("id", head).eq("is_demo", true), "demo accounts"),
  ]);
  if (news.error) console.error("Loading the newest News post failed:", news.error.message);
  // Read here, not through the helpers: they fall back to defaults, and a count needs the real answer
  if (programLinks.error || chatLinks.error) console.error("Counting the program's links failed:", (programLinks.error ?? chatLinks.error)!.message);
  const links =
    programLinks.error || chatLinks.error
      ? null
      : [
          programLinks.data?.signup_url,
          programLinks.data?.site_url,
          programLinks.data?.mentor_apply_url,
          chatLinks.data?.slack_url,
          chatLinks.data?.whatsapp_url,
        ].filter(Boolean).length;
  return {
    students,
    mentors,
    mentorsWaiting,
    lastNewsAt: (news.data?.created_at as string | undefined) ?? null,
    sentLast30Days: sent,
    linksSet: links,
    linksTotal: 5,
    demoAccounts: demo,
  };
}

/** This season's Bright Path Saturdays: how many are done, and how many in all. null if it can't load or there are none. */
export async function getSeasonProgress(): Promise<{ done: number; total: number } | null> {
  try {
    const today = localDay(new Date());
    const days = await getSeasonDays(today);
    if (days.length === 0) return null;
    return { done: days.filter((d) => d.day < today).length, total: days.length };
  } catch {
    return null;
  }
}

/**
 * A few students from each group, for the pictures on the facilitator's My Groups card. Names follow
 * the profile_cards rule (cards in groups.ts). An empty map if it fails (the pictures are left out).
 */
export async function getGroupStudents(viewer: Profile, classIds: string[], perGroup = 3): Promise<Map<string, Person[]>> {
  if (classIds.length === 0) return new Map();
  const { data, error } = await adminDb.from("enrollments").select("class_id, student_id").in("class_id", classIds);
  if (error) {
    console.error("Loading the groups' students failed:", error.message);
    return new Map();
  }
  const byGroup = new Map<string, string[]>();
  for (const r of data ?? []) {
    const list = byGroup.get(r.class_id as string) ?? [];
    if (list.length < perGroup) list.push(r.student_id as string);
    byGroup.set(r.class_id as string, list);
  }
  const people = await cards(viewer, [...byGroup.values()].flat()).catch(() => new Map<string, Person>());
  return new Map([...byGroup].map(([id, ids]) => [id, ids.flatMap((s) => (people.has(s) ? [people.get(s)!] : []))]));
}

/** The groups meeting on the same local day as this session, with their career field (for the admin's Next Session card) */
export async function getGroupsMeeting(startsAt: string): Promise<{ id: string; name: string; field: string | null }[]> {
  const day = localDay(startsAt);
  const from = new Date(new Date(startsAt).getTime() - 86_400_000).toISOString();
  const to = new Date(new Date(startsAt).getTime() + 86_400_000).toISOString();
  const { data, error } = await adminDb
    .from("sessions")
    .select("starts_at, classes(id, name, cluster)")
    .gte("starts_at", from)
    .lte("starts_at", to);
  if (error) {
    console.error("Loading the groups meeting failed:", error.message);
    return [];
  }
  type Row = { starts_at: string; classes: { id: string; name: string; cluster: string | null } | null };
  const groups = new Map<string, { id: string; name: string; cluster: string | null }>();
  for (const r of (data ?? []) as unknown as Row[]) {
    if (r.classes && localDay(r.starts_at) === day) groups.set(r.classes.id, r.classes);
  }
  const list = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
  const fields = await groupFields(list).catch(() => new Map<string, string | null>());
  return list.map((g) => ({ id: g.id, name: g.name, field: fields.get(g.id) ?? null }));
}

/** The admin's extra to-dos (beyond Review) and This Week's numbers. Any part that can't load is null. */
export type AdminWeek = {
  /** Students who aren't in any group yet */
  studentsWithoutGroup: number | null;
  /** In the last 7 days */
  posts: number | null;
  chatMessages: number | null;
  badges: number | null;
};

export async function getAdminWeek(): Promise<AdminWeek> {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const head = { count: "exact" as const, head: true };
  const [students, enrolled, posts, chat, badges] = await Promise.all([
    adminDb.from("profiles").select("id").eq("role", "student"),
    // Career groups only (Dec 16): a student only in a morning peer group still needs a group
    adminDb.from("enrollments").select("student_id, classes!inner(kind)").eq("classes.kind", "career"),
    count(adminDb.from("posts").select("id", head).eq("status", "visible").gte("created_at", since), "posts this week"),
    count(adminDb.from("chat_messages").select("id", head).not("class_id", "is", null).gte("created_at", since), "group chat messages this week"),
    count(adminDb.from("earned_badges").select("student_id", head).gte("earned_at", since), "badges this week"),
  ]);
  let studentsWithoutGroup: number | null = null;
  if (students.error || enrolled.error) {
    console.error("Counting students without a group failed:", (students.error ?? enrolled.error)!.message);
  } else {
    const inGroup = new Set((enrolled.data ?? []).map((e) => e.student_id as string));
    studentsWithoutGroup = (students.data ?? []).filter((g) => !inGroup.has(g.id as string)).length;
  }
  return { studentsWithoutGroup, posts, chatMessages: chat, badges };
}
