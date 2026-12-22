import { supabase as adminDb } from "@/lib/clients";
import { cards, groupAdults, isSessionKind, myGroupIds, type Person, type SessionKind } from "@/lib/groups";
import { localDay } from "@/lib/local-time";
import type { Profile } from "@/lib/roles";
import { getProgramDays, type ProgramDay } from "@/lib/program-days";

/**
 * The Schedule: the Bright Path sessions of this person's groups,
 * the same page for every role.
 *  - Who sees which groups is the same rule as the group pages (myGroupIds in groups.ts): students
 *    their group, facilitators the groups they run, mentors the groups they're assigned to,
 *    admins every group (with a filter by group).
 *  - Parents see their child's next sessions in "Coming Up" on their home page (getNextSessions);
 *    their child's full schedule will be on My Child, not on the Schedule page.
 * Each session has its day (Eastern time), kind (project work, workshop, site visit), place,
 * "This week" note, group and facilitators, and that Saturday's theme, skill of the day and
 * spotlight field (the same for every group). Names follow the profile_cards rule, like the group
 * pages (a documented exception).
 */

export type ScheduleItem = {
  id: string;
  groupId: string;
  groupName: string;
  startsAt: string;
  endsAt: string;
  kind: SessionKind;
  /** The session's place, or the group's usual place */
  location: string | null;
  notes: string | null;
  facilitators: Person[];
  /** That Saturday's theme, skill and spotlight field, the same for every group */
  day: ProgramDay | null;
};

export type Schedule = {
  /** The groups this person can see (for the admin filter), by name */
  groups: { id: string; name: string }[];
  today: ScheduleItem[];
  comingUp: ScheduleItem[];
  /** The most recent earlier sessions, most recent first */
  earlier: ScheduleItem[];
};

/** How many earlier sessions the Schedule shows (the rest are history) */
export const EARLIER_LIMIT = 20;

const SESSION_COLUMNS = "id, class_id, starts_at, ends_at, kind, location, notes";

type SessionRow = {
  id: string;
  class_id: string;
  starts_at: string;
  ends_at: string;
  kind: string;
  location: string | null;
  notes: string | null;
};

/**
 * Each day's details, or none if they can't load: they're extra, so the sessions
 * still show without them (code review, Nov 25)
 */
async function dayDetails(days: string[]): Promise<Map<string, ProgramDay>> {
  return getProgramDays(days).catch(() => new Map<string, ProgramDay>());
}

type GroupRow = { id: string; name: string; location: string | null };

/**
 * One session as the Schedule and "Coming Up" show it, written once for both (Nov 25): the day,
 * kind of day, place (or the group's usual place), "This week" note, facilitators and that
 * day's details. A new session detail is added here, and both places get it. Empty if the
 * session's group isn't one this person can see.
 */
function toItem(
  s: SessionRow,
  groups: Map<string, GroupRow>,
  facilitators: Map<string, Person[]>,
  days: Map<string, ProgramDay>,
): ScheduleItem[] {
  const g = groups.get(s.class_id);
  if (!g) return [];
  return [
    {
      id: s.id,
      groupId: s.class_id,
      groupName: g.name,
      startsAt: s.starts_at,
      endsAt: s.ends_at,
      kind: (isSessionKind(s.kind) ? s.kind : "project") as SessionKind,
      location: (s.location ?? g.location) || null,
      notes: s.notes ?? null,
      facilitators: facilitators.get(s.class_id) ?? [],
      day: days.get(localDay(s.starts_at)) ?? null,
    },
  ];
}

function failed(message: string): never {
  console.error("Loading the schedule failed:", message);
  throw new Error("Loading the schedule failed");
}

/**
 * Sessions this person can see, with their groups and facilitators: today's and later ones
 * (upcoming), and optionally the most recent earlier ones. groupId: only that group; sessionId:
 * only that session (past or not). Throws if the database fails, so the page shows "couldn't
 * load" (or "taking longer than usual"), never an empty schedule.
 */
export async function getSessions(
  profile: Profile,
  {
    groupId,
    sessionId,
    earlier = 0,
    withDays = true,
  }: { groupId?: string; sessionId?: string; earlier?: number; withDays?: boolean } = {},
): Promise<{ groups: { id: string; name: string }[]; upcoming: ScheduleItem[]; earlier: ScheduleItem[] }> {
  const mine = await myGroupIds(profile).catch(() => failed("the person's groups"));

  // This person's sessions (and only the chosen group or session, if any)
  const sessions = () => {
    let q = adminDb.from("sessions").select(SESSION_COLUMNS);
    if (mine !== null) q = q.in("class_id", mine);
    if (groupId) q = q.eq("class_id", groupId);
    if (sessionId) q = q.eq("id", sessionId);
    return q;
  };
  let groupsQuery = adminDb.from("classes").select("id, name, location").eq("kind", "career").order("name");
  if (mine !== null) groupsQuery = groupsQuery.in("id", mine);

  // A day before now: enough to include all of today in local time, whatever the time
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [groups, upcoming, past] = await Promise.all([
    groupsQuery,
    sessionId ? sessions() : sessions().gte("starts_at", since).order("starts_at"),
    earlier > 0 && !sessionId
      ? sessions().lt("starts_at", since).order("starts_at", { ascending: false }).limit(earlier)
      : Promise.resolve({ data: [] as SessionRow[], error: null }),
  ]);
  const error = groups.error ?? upcoming.error ?? past.error;
  if (error) failed(error.message);

  const groupRows = groups.data ?? [];
  const group = new Map((groupRows as GroupRow[]).map((g) => [g.id, g]));
  const upcomingRows = (upcoming.data ?? []) as SessionRow[];
  const pastRows = (past.data ?? []) as SessionRow[];

  // Each group's facilitators, worked out once per group (names follow the profile_cards rule)
  const groupIds = [...new Set([...upcomingRows, ...pastRows].map((s) => s.class_id))];
  const adults = await groupAdults(groupIds);
  const [names, days] = await Promise.all([
    cards(profile, [...adults.facilitators.values()].flat()),
    withDays ? dayDetails([...upcomingRows, ...pastRows].map((s) => localDay(s.starts_at))) : new Map<string, ProgramDay>(),
  ]);
  const facilitators = new Map(
    groupIds.map((id) => [
      id,
      (adults.facilitators.get(id) ?? []).flatMap((p) => (names.has(p) ? [names.get(p)!] : [])).sort((a, b) => a.name.localeCompare(b.name)),
    ]),
  );

  const item = (s: SessionRow) => toItem(s, group, facilitators, days);

  // "Upcoming" is today (in local time) and later; the query took a day's margin, so the rest of
  // that margin goes back to "earlier"
  const today = localDay(new Date());
  const loaded = upcomingRows.flatMap(item);
  if (sessionId) return { groups: groupRows.map((g) => ({ id: g.id as string, name: g.name as string })), upcoming: loaded, earlier: [] };
  return {
    groups: groupRows.map((g) => ({ id: g.id as string, name: g.name as string })),
    upcoming: loaded.filter((s) => localDay(s.startsAt) >= today),
    earlier: [...loaded.filter((s) => localDay(s.startsAt) < today).reverse(), ...pastRows.flatMap(item)].slice(0, earlier),
  };
}

/** The Schedule page: today, coming up and the most recent earlier sessions. groupId: only that group (admins' filter). */
export async function getSchedule(profile: Profile, groupId?: string): Promise<Schedule> {
  const { groups, upcoming, earlier } = await getSessions(profile, { groupId, earlier: EARLIER_LIMIT });
  const today = localDay(new Date());
  return {
    groups,
    today: upcoming.filter((s) => localDay(s.startsAt) === today),
    comingUp: upcoming.filter((s) => localDay(s.startsAt) > today),
    earlier,
  };
}

/**
 * "Coming Up" on every home page (decided Nov 23): the next few sessions of this person's groups
 * that haven't ended yet (one from earlier today that's over isn't "coming up"). Light: only
 * `count` sessions, without facilitators' names. Parents get their child's groups' sessions.
 * Throws if the database fails.
 */
export async function getNextSessions(profile: Profile, count: number): Promise<ScheduleItem[]> {
  const mine = await myGroupIds(profile);
  if (mine !== null && mine.length === 0) return [];
  let sessions = adminDb
    .from("sessions")
    .select(SESSION_COLUMNS)
    .gt("ends_at", new Date().toISOString())
    .order("starts_at")
    .limit(count);
  if (mine !== null) sessions = sessions.in("class_id", mine);
  const { data, error } = await sessions;
  if (error) failed(error.message);
  const rows = (data ?? []) as SessionRow[];
  if (rows.length === 0) return [];

  const [{ data: groups, error: groupsError }, days] = await Promise.all([
    adminDb
      .from("classes")
      .select("id, name, location")
      .in("id", [...new Set(rows.map((r) => r.class_id))]),
    dayDetails(rows.map((r) => localDay(r.starts_at))),
  ]);
  if (groupsError) failed(groupsError.message);
  const group = new Map(((groups ?? []) as GroupRow[]).map((g) => [g.id, g]));
  // No facilitators' names here, to keep the home pages light
  return rows.flatMap((s) => toItem(s, group, new Map(), days));
}
