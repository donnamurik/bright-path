import { supabase as adminDb } from "@/lib/clients";
import type { Profile } from "@/lib/roles";
import { getNextSessions, type ScheduleItem } from "@/lib/schedule";
import { getGroupPage, getMyGroups, type Person } from "@/lib/groups";
import { getGroupProjectSummary, type ProjectSummary } from "@/lib/projects";
import { communityClassIds, getFeedFor } from "@/lib/community";
import { hiddenAuthors } from "@/lib/chat";
import { getGroupChatLinks, seesChatLinks, type GroupChatLinks } from "@/lib/group-links";

/*
 * A student's home page (Nov 30: "Student Home C"): community first. Their next session,
 * their group (its people, what's new in its chat, its project) and the newest Community post.
 * Each part loads on its own and is left out (null) if it fails, so one slow or broken part
 * never blanks the page. Server only. Names follow the profile_cards rule (cards in groups.ts).
 */

export type HomeGroup = {
  id: string;
  name: string;
  tier: string | null;
  cluster: string | null;
  /** Its career field, for its color (field-colors.ts), or null */
  field: string | null;
  mentors: Person[];
  facilitators: Person[];
  /** A few of the other students, for the avatar row */
  students: Person[];
  /** Messages in the group chat since they last opened it (others' messages only) */
  newMessages: number;
  project: ProjectSummary | null;
  /** Its Slack and WhatsApp links, if an admin set them */
  links: GroupChatLinks;
  /** They're in more than one group: the page links to My Groups for the rest */
  moreGroups: boolean;
};

export type HomePost = { author: string; group: string | null; body: string; createdAt: string };

const AVATARS = 4;

/** The next session is more than two weeks away (a break, like December): the page says so warmly */
export function afterLongBreak(startsAt: string): boolean {
  return new Date(startsAt).getTime() - Date.now() > 14 * 86_400_000;
}

/** Their next session (the first one that hasn't ended), or null. undefined if it couldn't load. */
export async function getNextSession(profile: Profile): Promise<ScheduleItem | null | undefined> {
  try {
    return (await getNextSessions(profile, 1))[0] ?? null;
  } catch {
    return undefined;
  }
}

/** A student who has never opened their group chat hears about this many days of messages */
const NEVER_OPENED_DAYS = 14;

/**
 * New messages in a group chat since they last opened it: others' messages only, and only ones they
 * may see (not from anyone they blocked or who blocked them, or an uncleared mentor: the same rule
 * as the chat itself, private.chat_author_visible; from the code review). 0 if unknown.
 * Never opened: the last two weeks, so a new student isn't greeted with the whole history.
 */
async function newMessagesIn(profile: Profile, classId: string): Promise<number> {
  const [state, hidden] = await Promise.all([
    adminDb.from("message_alert_state").select("opened_at").eq("profile_id", profile.id).eq("place", `group:${classId}`).maybeSingle(),
    hiddenAuthors(profile),
  ]);
  if (state.error) console.error("Loading when they last opened their group chat failed:", state.error.message);
  if (hidden === null) return 0; // can't tell who's hidden: say nothing rather than count them
  const since = (state.data?.opened_at as string | null) ?? new Date(Date.now() - NEVER_OPENED_DAYS * 86_400_000).toISOString();
  let query = adminDb
    .from("chat_messages")
    .select("id", { count: "exact", head: true })
    .eq("class_id", classId)
    .neq("author_id", profile.id)
    .gt("created_at", since);
  if (hidden.size > 0) query = query.not("author_id", "in", `(${[...hidden].join(",")})`);
  const { count, error } = await query;
  if (error) {
    console.error("Counting new group messages failed:", error.message);
    return 0;
  }
  return count ?? 0;
}

/**
 * Their group for the home page: the first of their groups (students are usually in one), with its people,
 * new messages and project. null if they aren't in a group yet; undefined if it couldn't load.
 */
export async function getHomeGroup(profile: Profile): Promise<HomeGroup | null | undefined> {
  const groups = await getMyGroups(profile);
  if (groups === null) return undefined;
  // Their career group (Dec 17: project teams are separate), the one they're next together with (their
  // Bright Path Saturdays), else the first by name; the project is their project team's, if they have one
  const careers = groups.filter((g) => g.kind !== "team");
  const pool = careers.length > 0 ? careers : groups;
  const first = [...pool].filter((g) => g.nextStartsAt).sort((a, b) => a.nextStartsAt!.localeCompare(b.nextStartsAt!))[0] ?? pool[0];
  if (!first) return null;
  const team = groups.find((g) => g.kind === "team");
  try {
    const [page, newMessages, project, links] = await Promise.all([
      getGroupPage(profile, first.id, { readOnly: true }),
      newMessagesIn(profile, first.id),
      // Their project team's brief (projects belong to teams, Dec 17)
      team ? getGroupProjectSummary(team.id).catch(() => null) : Promise.resolve(null),
      seesChatLinks(profile) ? getGroupChatLinks(first.id) : Promise.resolve({ slack: null, whatsapp: null }),
    ]);
    if (!page) return undefined;
    return {
      id: first.id,
      name: first.name,
      tier: first.tier,
      cluster: first.cluster,
      field: first.field,
      mentors: page.mentors,
      facilitators: page.facilitators,
      students: page.students.filter((s) => s.id !== profile.id).slice(0, AVATARS),
      newMessages,
      project,
      links,
      moreGroups: groups.length > 1,
    };
  } catch {
    return undefined;
  }
}

/** The newest Community post they can see (not their own), or null. */
export async function getNewestPost(profile: Profile): Promise<HomePost | null> {
  try {
    const ids = await communityClassIds(profile);
    const posts = await getFeedFor(profile, ids, undefined, { readOnly: true, limit: 5, visibleOnly: true });
    const post = (posts ?? []).find((p) => !p.mine);
    if (!post) return null;
    const a = post.author;
    return {
      author: `${a.nickname || a.first_name} ${a.last_name}`,
      group: post.group,
      body: post.body,
      createdAt: post.created_at,
    };
  } catch {
    return null;
  }
}
