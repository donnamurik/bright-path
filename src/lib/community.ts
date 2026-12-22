import { blockedEitherWay, hiddenPeople } from "@/lib/blocks";
import { supabase as adminDb } from "@/lib/clients";
import { connectedClassIds, myChildren } from "@/lib/connections";
import { canComment, canReact, REACTIONS, type ReactionKind } from "@/lib/community-rules";
import { photoLinks } from "@/lib/photos";
import type { MentorKind, Profile, Role } from "@/lib/roles";
import { isUuid } from "@/lib/text";

/**
 * Community: posts, comments and reactions from the Bright Path community.
 *  - A post is for everyone in Bright Path (class_id null) or for one group.
 *  - Who sees a group's posts (same as the database's can_see_community rule): its students
 *    and facilitators, the students' parents and mentors, and admins.
 *  - Students, facilitators, mentors and admins post, comment and react; parents never post or
 *    comment, and react only as PARENT_REACTIONS allows (Nov 28). Who can do what is in
 *    src/lib/community-rules.ts.
 *  - Blocks: posts and comments by students this person blocked, or who blocked
 *    them, are left out (src/lib/blocks.ts). Admins see everything.
 *
 * Read with the secret key on the server and filtered here, like News, so admin "View as"
 * shows what that role really sees. Emails and phone numbers are never selected.
 */

/** How many posts the feed shows. No endless scroll (Settled Plan, Nov 10). */
export const FEED_LIMIT = 30;

/** The most comments shown under one post */
const COMMENTS_PER_POST = 50;

export { ALT_LIMIT, POST_LIMIT } from "@/lib/community-limits";
export { canPost, photoMode, type PhotoMode } from "@/lib/community-rules";

export type Group = { id: string; name: string };

export type Author = {
  id: string;
  first_name: string;
  last_name: string; // "R." for students, unless the viewer may see the full name
  nickname: string | null;
  role: Role;
  avatar: unknown;
  /** Mentors: industry or college mentor (Nov 24), shown instead of "Mentor" */
  mentor_kind?: MentorKind | null;
  /** Students: a peer leader, shown as a "Peer Leader" tag */
  is_peer_leader?: boolean;
};

export type CommunityPost = {
  id: string;
  body: string;
  status: "visible" | "held" | "hidden";
  created_at: string;
  group: string | null; // the group's name, or null for everyone in Bright Path
  /** The group's career field ("tech"), for its color; null for everyone or no field */
  groupField: string | null;
  photo: { url: string; alt: string } | null; // url is a temporary link (see src/lib/photos.ts)
  author: Author;
  mine: boolean;
  /** The poster turned comments off */
  commentsOff: boolean;
  /** Visible comments, plus the viewer's own that are being checked; oldest first (the latest 50) */
  comments: CommunityComment[];
  /** There are more comments than the ones shown (only the latest are shown) */
  moreComments: boolean;
  /** Can the viewer write a comment here? (false while using "View as": it's read-only) */
  canComment: boolean;
  /** Can the viewer react? */
  canReact: boolean;
  /** Can the viewer change their own things here (edit, delete, comments on/off)? false in "View as" */
  canChange: boolean;
  /** Can the viewer report things here (not in "View as")? Their own items can't be reported. */
  canReport: boolean;
  /** Is the viewer an admin who can hide and remove (not in "View as")? */
  canModerate: boolean;
  /** The viewer is a suspended student: they can read, delete and report, but not write or react */
  paused: boolean;
  /** The viewer's role, to offer Block in the Report form; null in "View as" (read-only) */
  viewerRole: Role | null;
  /** The reactions the viewer gave this post */
  myReactions: ReactionKind[];
  /** How many of each reaction: ONLY for the poster's own posts (no public counts), otherwise null */
  reactionCounts: Record<ReactionKind, number> | null;
};

export type CommunityComment = {
  id: string;
  body: string;
  status: "visible" | "held" | "hidden";
  created_at: string;
  edited_at: string | null;
  author: Author;
  mine: boolean;
};

/**
 * The groups this person is connected to, the same as the database's can_see_community rule
 * (News's rule plus mentors' mentee groups). null means every group (admins).
 * Look it up once per page and pass it to getGroupsFor and getFeedFor.
 */
export function communityClassIds(profile: Profile): Promise<string[] | null> {
  return connectedClassIds(profile, { includeMentees: true });
}

/**
 * The groups shown as filters, and the groups this person can post to: the same list
 * (the groups they're connected to; every group for admins). Parents get filters but
 * no posting.
 */
export async function getGroupsFor(ids: string[] | null): Promise<Group[]> {
  // Career groups only (Dec 16): morning peer groups talk in their chat, not Community
  let query = adminDb.from("classes").select("id, name").eq("kind", "career").order("name");
  if (ids !== null) {
    if (ids.length === 0) return [];
    query = query.in("id", ids);
  }
  const { data } = await query;
  return (data ?? []) as Group[];
}

/**
 * The feed, newest first: visible posts for everyone, plus visible posts for this person's
 * groups, plus their own posts that are being checked ("held") or hidden by staff (they see
 * "Hidden by staff"). Each post comes with its comments and reactions.
 * Posts and comments by people blocked either way are left out.
 * groupId narrows it to one group (already checked to be one of theirs).
 * readOnly (admin "View as"): shows everything, but nothing can be added or changed.
 * paused (a suspended student): no commenting, editing or new reactions; they can still
 * read, delete their own things, take back their reactions and report (the server checks this again).
 * null if the block list couldn't be loaded: then nothing is shown, rather than risk showing
 * posts by blocked students (the page says it couldn't load).
 */
export async function getFeedFor(
  profile: Profile,
  classIds: string[] | null,
  groupId?: string,
  {
    readOnly = false,
    paused = false,
    limit = FEED_LIMIT,
    visibleOnly = false,
  }: {
    readOnly?: boolean;
    paused?: boolean;
    /** fewer posts, for a short view */
    limit?: number;
    /** only visible posts, not their own that are being checked or hidden (a short view) */
    visibleOnly?: boolean;
  } = {},
): Promise<CommunityPost[] | null> {
  const [blocked, untrained] = await Promise.all([hiddenPeople(profile), untrainedMentors(profile)]);
  if (blocked === null || untrained === null) return null;
  const hidden = [...blocked, ...untrained];
  let query = adminDb
    .from("posts")
    .select("id, body, status, created_at, class_id, author_id, image_url, image_alt, comments_off, classes(name, cluster)")
    .or(visibleOnly ? "status.eq.visible" : `status.eq.visible,and(status.in.(held,hidden),author_id.eq.${profile.id})`)
    .order("created_at", { ascending: false })
    .limit(limit);
  // Left out in the query itself, so the feed still shows up to `limit` posts
  if (hidden.length > 0) query = query.not("author_id", "in", `(${hidden.join(",")})`);

  if (groupId) {
    query = query.eq("class_id", groupId);
  } else if (classIds !== null) {
    query =
      classIds.length > 0
        ? query.or(`class_id.is.null,class_id.in.(${classIds.join(",")})`)
        : query.is("class_id", null);
  }

  const { data, error } = await query;
  if (error) {
    // null, not [], so the page says "couldn't load" rather than "no posts yet"
    console.error("Loading the Community feed failed:", error.message);
    return null;
  }

  type Row = {
    id: string;
    body: string;
    status: CommunityPost["status"];
    created_at: string;
    class_id: string | null;
    author_id: string;
    image_url: string | null;
    image_alt: string | null;
    comments_off: boolean;
    classes: { name: string; cluster: string | null } | { name: string; cluster: string | null }[] | null;
  };
  const rows = (data ?? []) as unknown as Row[];
  // Only visible posts get comments and reactions (not ones still being checked)
  const visibleIds = rows.filter((r) => r.status === "visible").map((r) => r.id);
  const myPostIds = rows.filter((r) => r.author_id === profile.id).map((r) => r.id);

  const [comments, reactions, links, authors, children] = await Promise.all([
    getComments(profile.id, visibleIds, hidden),
    getReactions(profile.id, visibleIds, myPostIds),
    photoLinks(rows.flatMap((r) => (r.image_url ? [r.image_url] : []))),
    getAuthors(profile, [...new Set(rows.map((r) => r.author_id))]),
    // A parent's own children, for which posts they can react to (PARENT_REACTIONS). If the lookup
    // fails it's none: only staff posts, the more private choice
    profile.role === "parent" ? myChildren(profile.id).then((ids) => new Set(ids)) : Promise.resolve(new Set<string>()),
  ]);
  // Commenters who didn't write a post shown here
  const commenterIds = [...new Set(comments.rows.map((c) => c.author_id))].filter((id) => !authors.has(id));
  if (commenterIds.length > 0) {
    for (const [id, a] of await getAuthors(profile, commenterIds)) authors.set(id, a);
  }

  return rows.flatMap((r) => {
    const author = authors.get(r.author_id);
    if (!author) return [];
    const groupRow = Array.isArray(r.classes) ? r.classes[0] : r.classes;
    const group = groupRow?.name;
    const visible = r.status === "visible";
    const mine = r.author_id === profile.id;
    return [
      {
        id: r.id,
        body: r.body,
        status: r.status,
        created_at: r.created_at,
        group: group ?? null,
        groupField: groupRow?.cluster ?? null,
        photo: r.image_url && links.has(r.image_url) ? { url: links.get(r.image_url)!, alt: r.image_alt ?? "" } : null,
        author,
        mine,
        commentsOff: r.comments_off,
        comments: comments.rows.flatMap((c) => {
          const commenter = authors.get(c.author_id);
          if (c.post_id !== r.id || !commenter) return [];
          return [
            {
              id: c.id,
              body: c.body,
              status: c.status,
              created_at: c.created_at,
              edited_at: c.edited_at,
              author: commenter,
              mine: c.author_id === profile.id,
            },
          ];
        }),
        moreComments: comments.more.has(r.id),
        canComment: !readOnly && !paused && visible && !r.comments_off && canComment(profile.role, author.role),
        canReact:
          !readOnly && !paused && visible && canReact(profile.role, { authorRole: author.role, byMyChild: children.has(r.author_id) }),
        paused,
        canChange: !readOnly,
        canReport: !readOnly && visible,
        canModerate: !readOnly && profile.role === "admin",
        viewerRole: readOnly ? null : profile.role,
        myReactions: reactions.mine.get(r.id) ?? [],
        reactionCounts: mine ? (reactions.counts.get(r.id) ?? emptyCounts()) : null,
      },
    ];
  });
}

type CommentRow = {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  status: CommunityComment["status"];
  created_at: string;
  edited_at: string | null;
};

/**
 * Comments on these posts: visible ones, plus this person's own that are being checked or hidden,
 * leaving out comments by people blocked either way.
 * Each post separately, so a busy post can't crowd out the others: the latest
 * COMMENTS_PER_POST on each (shown oldest first), and which posts have more than that.
 */
async function getComments(viewerId: string, postIds: string[], hidden: string[]) {
  const results = await Promise.all(
    postIds.map(async (postId) => {
      let query = adminDb
        .from("comments")
        .select("id, post_id, author_id, body, status, created_at, edited_at")
        .eq("post_id", postId)
        .or(`status.eq.visible,and(status.in.(held,hidden),author_id.eq.${viewerId})`);
      if (hidden.length > 0) query = query.not("author_id", "in", `(${hidden.join(",")})`);
      const { data, error } = await query
        .order("created_at", { ascending: false })
        .limit(COMMENTS_PER_POST + 1); // one extra, to know whether there are more
      if (error) console.error("Loading Community comments failed:", error.message);
      const rows = (data ?? []) as CommentRow[];
      return { postId, rows: rows.slice(0, COMMENTS_PER_POST).reverse(), more: rows.length > COMMENTS_PER_POST };
    }),
  );
  return {
    rows: results.flatMap((r) => r.rows),
    more: new Set(results.filter((r) => r.more).map((r) => r.postId)),
  };
}

/** A count of 0 for every reaction (built from the one list in community-rules.ts). */
function emptyCounts(): Record<ReactionKind, number> {
  return Object.fromEntries(REACTIONS.map((r) => [r.kind, 0])) as Record<ReactionKind, number>;
}

/**
 * Reactions: the ones this person gave (on the posts shown), and the counts on their own posts.
 * Nobody else's counts are read (Settled Plan: no public like counts).
 */
async function getReactions(viewerId: string, postIds: string[], myPostIds: string[]) {
  const mine = new Map<string, ReactionKind[]>();
  const counts = new Map<string, Record<ReactionKind, number>>();
  if (postIds.length === 0) return { mine, counts };

  type Row = { post_id: string; kind: ReactionKind };
  const [given, onMine] = await Promise.all([
    adminDb.from("reactions").select("post_id, kind").eq("profile_id", viewerId).in("post_id", postIds),
    myPostIds.length > 0
      ? adminDb.from("reactions").select("post_id, kind").in("post_id", myPostIds)
      : Promise.resolve({ data: [] as Row[] }),
  ]);
  for (const r of (given.data ?? []) as Row[]) {
    mine.set(r.post_id, [...(mine.get(r.post_id) ?? []), r.kind]);
  }
  for (const r of (onMine.data ?? []) as Row[]) {
    const c = counts.get(r.post_id) ?? emptyCounts();
    c[r.kind] += 1;
    counts.set(r.post_id, c);
  }
  return { mine, counts };
}

/**
 * The posters' and commenters' names and pictures. Like the profile_cards view: everyone's full
 * name (the Bright Path site shows full names too; until then
 * students showed as first name and last initial). (Community follows the view's rule.)
 * Also used for the Blocked list, which follows the same rule.
 */
export async function getAuthors(viewer: Profile, ids: string[]): Promise<Map<string, Author>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await adminDb
    .from("profiles")
    .select("id, first_name, last_name, nickname, role, avatar, mentor_kind, is_peer_leader")
    .in("id", ids);
  if (error) console.error("Loading names failed:", error.message);

  return new Map(((data ?? []) as Author[]).map((a) => [a.id, a]));
}

/**
 * A post this person can see and act on (comment, react, report, turn comments off), or null.
 * The same rule as the feed: visible, and for everyone or one of their groups (admins: any),
 * and no block between them and the poster, either way.
 */
export async function findVisiblePost(profile: Profile, postId: string) {
  if (!isUuid(postId)) return null;
  const { data } = await adminDb
    .from("posts")
    .select("id, author_id, class_id, status, comments_off, body")
    .eq("id", postId)
    .maybeSingle();
  if (!data || data.status !== "visible") return null;
  if (data.class_id) {
    // If the group lookup fails, say no (the action shows its usual message and keeps what they
    // typed), rather than the error page (from the code review of the clean-up PR)
    const classIds = await communityClassIds(profile).catch(() => [] as string[]);
    if (classIds !== null && !classIds.includes(data.class_id as string)) return null;
  }
  const { data: author } = await adminDb
    .from("profiles")
    .select("role, training_complete")
    .eq("id", data.author_id)
    .maybeSingle();
  const authorRole = ((author?.role as Role | undefined) ?? "student") as Role;
  // A mentor whose training isn't complete: no comments or reactions from anyone else, the same
  // as the feed leaving their posts out. Admins can still act.
  if (
    authorRole === "mentor" &&
    !author?.training_complete &&
    data.author_id !== profile.id &&
    profile.role !== "admin"
  ) {
    return null;
  }
  if (await blockedEitherWay(profile, { id: data.author_id as string, role: authorRole })) return null;
  return {
    id: data.id as string,
    authorId: data.author_id as string,
    authorRole,
    commentsOff: data.comments_off as boolean,
    body: data.body as string,
  };
}

/** The poster's last few posts, oldest first, for the conversation-pattern check. */
export async function recentPostsBy(authorId: string, count: number): Promise<string[]> {
  const { data } = await adminDb
    .from("posts")
    .select("body")
    .eq("author_id", authorId)
    .order("created_at", { ascending: false })
    .limit(count);
  return (data ?? []).map((r) => r.body as string).reverse();
}

/**
 * The last few VISIBLE comments on a post, oldest first, for the conversation-pattern check
 *. Comments being checked or hidden by staff are left out, so they can't cause
 * other people's comments to be held. When a comment is edited (before), only the comments
 * written before it count.
 */
export async function recentCommentsOn(
  postId: string,
  count: number,
  before?: { id: string; createdAt: string },
): Promise<string[]> {
  let query = adminDb
    .from("comments")
    .select("body")
    .eq("post_id", postId)
    .eq("status", "visible")
    .order("created_at", { ascending: false })
    .limit(count);
  if (before) query = query.neq("id", before.id).lt("created_at", before.createdAt);
  const { data } = await query;
  return (data ?? []).map((r) => r.body as string).reverse();
}

/** "Nov 14, 9:00 AM" in Eastern time (project rule: times are shown in Eastern time). */
export function formatPostTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/**
 * Mentors whose training isn't complete: their posts and comments are
 * left out of everyone else's feed, so students never see a mentor before their training is done
 * (for example after an admin unticks it). null if it couldn't be loaded (the feed then shows
 * nothing, the safer answer).
 */
export async function untrainedMentors(viewer: Profile): Promise<string[] | null> {
  if (viewer.role === "admin") return []; // admins see everything, to moderate it
  const { data, error } = await adminDb.from("profiles").select("id").eq("role", "mentor").eq("training_complete", false);
  if (error) {
    console.error("Loading mentors in training failed:", error.message);
    return null;
  }
  return data.map((m) => m.id as string).filter((id) => id !== viewer.id);
}

/**
 * How many posts they can see that arrived since they last opened Community (
 * Dec 12), for a quiet number on the Community tab: never an alert or email, and nothing for
 * someone who hasn't opened Community yet. Posts for everyone and for their groups, not their own,
 * not by anyone in a block with them or an uncleared mentor. 0 if anything can't be loaded.
 */
export async function newCommunityPostCount(profile: Profile): Promise<number> {
  try {
    if (profile.role === "mentor" && !profile.training_complete) return 0;
    const { data: me } = await adminDb.from("profiles").select("community_seen_at").eq("id", profile.id).maybeSingle();
    const since = (me?.community_seen_at as string | null) ?? null;
    if (!since) return 0;
    const [classIds, blocked, uncleared] = await Promise.all([communityClassIds(profile), hiddenPeople(profile), untrainedMentors(profile)]);
    if (blocked === null || uncleared === null) return 0;
    let q = adminDb.from("posts").select("author_id, class_id").eq("status", "visible").gt("created_at", since).neq("author_id", profile.id).limit(100);
    if (classIds !== null) q = classIds.length ? q.or(`class_id.is.null,class_id.in.(${classIds.join(",")})`) : q.is("class_id", null);
    const { data, error } = await q;
    if (error) return 0;
    const hidden = new Set([...blocked, ...uncleared]);
    return (data ?? []).filter((p) => !hidden.has(p.author_id as string)).length;
  } catch {
    return 0;
  }
}

/** They opened Community: newer posts count from now. Not while an admin uses "View as". */
export async function markCommunitySeen(profileId: string, at: Date): Promise<void> {
  const { error } = await adminDb.from("profiles").update({ community_seen_at: at.toISOString() }).eq("id", profileId);
  if (error) console.error("Saving when Community was opened failed:", error.message);
}
