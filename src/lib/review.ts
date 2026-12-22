import { cache } from "react";
import { supabase as adminDb } from "@/lib/clients";
import type { ReportReason } from "@/lib/community-rules";
import { photoLinks } from "@/lib/photos";
import type { Role } from "@/lib/roles";

/**
 * The admin Review tab: posts and comments being checked (held by
 * automatic moderation), open reports, posts and comments hidden by staff, and the latest
 * admin actions. The full audit log is in src/lib/audit-log.ts.
 * Admins only: the page checks that first. Emails and phone numbers are never selected.
 */

export type Person = { name: string; role: Role } | null;

/** A person's blocks, so staff see the full picture in a safety review */
export type BlockSummary = { blocked: string[]; blockedBy: string[] };

/** A post's photo, through a one-hour private link (src/lib/photos.ts), with its alt text */
export type ReviewPhoto = { url: string; alt: string } | null;

export type OpenReport = {
  id: string;
  created_at: string;
  /** "message": a group chat message */
  kind: "post" | "comment" | "message";
  reason: ReportReason;
  note: string | null;
  /** The text AS IT WAS WHEN REPORTED (a copy saved with the report) */
  reportedText: string;
  /** The text now, only when the writer has changed it since; otherwise null */
  currentText: string | null;
  /** A post's photo, so admins can check it (photos are never sent to Claude) */
  photo: ReviewPhoto;
  /** The student who reported it also blocked the writer, so staff can follow up.
   *  Kept on the report, so it stays even if they unblock later. */
  alsoBlocked: boolean;
  /** ...and the block is still in place (they haven't unblocked) */
  stillBlocked: boolean;
  /** visible, held or hidden; null when the item was removed */
  itemStatus: "visible" | "held" | "hidden" | null;
  itemId: string | null;
  /** The post to open in Community, when it's visible there */
  postLink: string | null;
  /** The group chat or one-on-one conversation to open, for a message that's still there */
  chatLink: string | null;
  /** A one-on-one message between two students, not a group chat message */
  direct: boolean;
  reporter: Person;
  author: Person;
  /** The writer's profile id (for Suspend and the writer's history), or null if they're gone */
  authorId: string | null;
  /** How long it has been waiting, in minutes (worked out when the page loads) */
  waitingMinutes: number;
  /** The writer's and the reporter's blocks, when they have any */
  authorBlocks: BlockSummary | null;
  reporterBlocks: BlockSummary | null;
};

/** Why automatic moderation held it (the categories in src/lib/moderation.ts) */
export type HeldCategory = "safety" | "contact" | "language" | "unkind" | "pattern" | "check" | "ok" | "photo";

/** A post or comment that automatic moderation held, waiting for a staff decision */
export type HeldItem = {
  kind: "post" | "comment";
  id: string;
  body: string;
  /** When it was held (the check), and how long it has been waiting, in minutes */
  heldAt: string;
  waitingMinutes: number;
  category: HeldCategory;
  author: Person;
  /** The writer's profile id (for Suspend and the writer's history) */
  authorId: string;
  /** The automatic check that held it */
  checkId: string | null;
  authorBlocks: BlockSummary | null;
  photo: ReviewPhoto;
  /** For a comment: the post it's on, and the few visible comments just before it */
  context: { post: { body: string; author: Person }; before: { body: string; author: Person }[] } | null;
};

export type HiddenItem = {
  kind: "post" | "comment";
  id: string;
  body: string;
  created_at: string;
  author: Person;
  photo: ReviewPhoto;
};

export type AdminAction = {
  id: string;
  created_at: string;
  action: "hide" | "show" | "remove" | "dismiss" | "allow" | "warn" | "suspend" | "lift";
  /** "person" for suspensions */
  kind: "post" | "comment" | "person" | "message";
  admin: Person;
  author: Person;
  content: string | null;
  /** For a suspension: how long ("1 day") */
  note: string | null;
};

/** Full names for admins (they see everyone's), by profile id. */
export async function people(ids: (string | null)[]): Promise<Map<string, Person>> {
  const wanted = [...new Set(ids.filter((id): id is string => !!id))];
  if (wanted.length === 0) return new Map();
  const { data } = await adminDb.from("profiles").select("id, first_name, last_name, role").in("id", wanted);
  return new Map(
    (data ?? []).map((p) => [p.id as string, { name: `${p.first_name} ${p.last_name}`.trim(), role: p.role as Role }]),
  );
}

/** The most non-safety reports shown at once (safety reports are always all shown) */
const OTHER_REPORTS_LIMIT = 100;

type PostRow = { id: string; body: string; status: string; image_url: string | null; image_alt: string | null };
type CommentRow = { id: string; body: string; status: string };

/**
 * Open reports: every "worried someone isn't safe" report first (never cut off, so the badge
 * and the list always agree), then the newest others.
 */
export async function getOpenReports(): Promise<OpenReport[]> {
  const columns = "id, created_at, kind, reason, note, content, post_id, comment_id, message_id, reporter_id, author_id, also_blocked";
  const [safety, others] = await Promise.all([
    adminDb.from("reports").select(columns).eq("status", "open").eq("reason", "safety").order("created_at", { ascending: false }),
    adminDb
      .from("reports")
      .select(columns)
      .eq("status", "open")
      .neq("reason", "safety")
      .order("created_at", { ascending: false })
      .limit(OTHER_REPORTS_LIMIT),
  ]);
  if (safety.error || others.error) console.error("Loading reports failed:", (safety.error ?? others.error)?.message);
  const rows = [...(safety.data ?? []), ...(others.data ?? [])];

  const postIds = [...new Set(rows.map((r) => r.post_id as string | null).filter((id): id is string => !!id))];
  const commentIds = rows.map((r) => r.comment_id as string | null).filter((id): id is string => !!id);
  // Reporters who blocked someone with a report: is the block still there? (by the pair of
  // students, so a later report about the same student doesn't change an earlier card)
  const blockers = [...new Set(rows.filter((r) => r.also_blocked).map((r) => r.reporter_id as string | null))].filter(
    (id): id is string => !!id,
  );
  const messageIds = rows.map((r) => r.message_id as string | null).filter((id): id is string => !!id);
  const [posts, comments, names, blocks, summaries, messages] = await Promise.all([
    postIds.length
      ? adminDb.from("posts").select("id, body, status, image_url, image_alt").in("id", postIds)
      : Promise.resolve({ data: [] as PostRow[] }),
    commentIds.length
      ? adminDb.from("comments").select("id, body, status").in("id", commentIds)
      : Promise.resolve({ data: [] as CommentRow[] }),
    people(rows.flatMap((r) => [r.reporter_id as string | null, r.author_id as string | null])),
    blockers.length
      ? adminDb.from("blocks").select("blocker_id, blocked_id").in("blocker_id", blockers)
      : Promise.resolve({ data: [] as { blocker_id: string; blocked_id: string }[] }),
    blockSummaries(rows.flatMap((r) => [r.reporter_id as string | null, r.author_id as string | null])),
    messageIds.length
      ? adminDb.from("chat_messages").select("id, class_id, conversation_id, body").in("id", messageIds)
      : Promise.resolve({ data: [] as { id: string; class_id: string | null; conversation_id: string | null; body: string }[] }),
  ]);
  const messageById = new Map((messages.data ?? []).map((m) => [m.id as string, m]));
  const blockedPairs = new Set((blocks.data ?? []).map((b) => `${b.blocker_id}:${b.blocked_id}`));
  const postById = new Map(((posts.data ?? []) as PostRow[]).map((p) => [p.id, p]));
  const commentById = new Map(((comments.data ?? []) as CommentRow[]).map((c) => [c.id, c]));
  const links = await photoLinks(
    rows.flatMap((r) => {
      const post = r.kind === "post" && r.post_id ? postById.get(r.post_id as string) : undefined;
      return post?.image_url ? [post.image_url] : [];
    }),
  );

  return rows.map((r) => {
    const post = r.post_id ? postById.get(r.post_id as string) : undefined;
    const message = r.message_id ? messageById.get(r.message_id as string) : undefined;
    // A chat message has no status: it's there (visible) or it was removed
    const item =
      r.kind === "message"
        ? message
          ? { id: message.id as string, body: message.body as string, status: "visible" }
          : undefined
        : r.kind === "post"
          ? post
          : r.comment_id
            ? commentById.get(r.comment_id as string)
            : undefined;
    const reportedText = r.content as string;
    const photo =
      r.kind === "post" && post?.image_url && links.has(post.image_url)
        ? { url: links.get(post.image_url)!, alt: post.image_alt ?? "" }
        : null;
    return {
      id: r.id as string,
      created_at: r.created_at as string,
      kind: r.kind as OpenReport["kind"],
      reason: r.reason as ReportReason,
      note: (r.note as string | null) ?? null,
      reportedText,
      currentText: item && item.body !== reportedText ? item.body : null,
      photo,
      alsoBlocked: r.also_blocked as boolean,
      stillBlocked: blockedPairs.has(`${r.reporter_id}:${r.author_id}`),
      itemStatus: (item?.status as OpenReport["itemStatus"]) ?? null,
      itemId: item ? item.id : null,
      postLink: post?.status === "visible" ? `/community#post-${post.id}` : null,
      chatLink: message
        ? message.class_id
          ? `/messages/group/${message.class_id}#message-${message.id}`
          : `/messages/direct/${message.conversation_id}#message-${message.id}`
        : null,
      direct: r.kind === "message" && !!message && !message.class_id,
      reporter: names.get(r.reporter_id as string) ?? null,
      author: names.get(r.author_id as string) ?? null,
      authorId: (r.author_id as string | null) ?? null,
      waitingMinutes: minutesSince(r.created_at as string),
      authorBlocks: summaries.get(r.author_id as string) ?? null,
      reporterBlocks: summaries.get(r.reporter_id as string) ?? null,
    };
  });
}

/**
 * Each person's blocks, both ways, with names (only people who have any). Only students can
 * be in a block, so this is usually empty.
 */
export async function blockSummaries(ids: (string | null)[]): Promise<Map<string, BlockSummary>> {
  const wanted = [...new Set(ids.filter((id): id is string => !!id))];
  if (wanted.length === 0) return new Map();
  const list = wanted.join(",");
  const { data, error } = await adminDb
    .from("blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.in.(${list}),blocked_id.in.(${list})`);
  if (error) console.error("Loading blocks for Review failed:", error.message);
  const rows = data ?? [];
  if (rows.length === 0) return new Map();
  const names = await people(rows.flatMap((r) => [r.blocker_id as string, r.blocked_id as string]));
  const name = (id: string) => names.get(id)?.name ?? "someone no longer in the app";
  const result = new Map<string, BlockSummary>();
  for (const id of wanted) {
    const blocked = rows.filter((r) => r.blocker_id === id).map((r) => name(r.blocked_id as string));
    const blockedBy = rows.filter((r) => r.blocked_id === id).map((r) => name(r.blocker_id as string));
    if (blocked.length || blockedBy.length) result.set(id, { blocked, blockedBy });
  }
  return result;
}

/** Minutes from then until now (never less than 0) */
function minutesSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
}

/** How many visible comments before a held comment are shown, for context */
const CONTEXT_COMMENTS = 3;

/** The most held non-safety items of each kind shown at once (safety items are always all shown) */
const HELD_LIMIT = 100;

/** The most visible comments read for context, across all the posts with held comments */
const CONTEXT_LIMIT = 2000;

type HeldRow = {
  id: string;
  body: string;
  created_at: string;
  author_id: string;
  post_id?: string;
  image_url?: string | null;
  image_alt?: string | null;
  moderation_checks: { id: string; created_at: string; category: string } | null;
};

/**
 * Posts and comments held by automatic moderation ("being checked"), for a staff decision:
 * safety signals first (never cut off, so the badge and the list agree), then the ones
 * waiting longest. Comments come with their post and the few comments before them, so staff
 * can see the conversation.
 * null if they couldn't be loaded: then Review says so, rather than "nothing is waiting".
 */
export async function getHeldItems(): Promise<HeldItem[] | null> {
  const check = "moderation_checks(id, created_at, category)";
  const safetyCheck = "moderation_checks!inner(id, created_at, category)";
  const postColumns = "id, body, created_at, author_id, image_url, image_alt";
  const commentColumns = "id, body, created_at, author_id, post_id";
  const results = await Promise.all([
    // Every held safety item, however many
    adminDb.from("posts").select(`${postColumns}, ${safetyCheck}`).eq("status", "held").eq("moderation_checks.category", "safety"),
    adminDb.from("comments").select(`${commentColumns}, ${safetyCheck}`).eq("status", "held").eq("moderation_checks.category", "safety"),
    // The others, oldest first
    adminDb.from("posts").select(`${postColumns}, ${check}`).eq("status", "held").order("created_at", { ascending: true }).limit(HELD_LIMIT),
    adminDb.from("comments").select(`${commentColumns}, ${check}`).eq("status", "held").order("created_at", { ascending: true }).limit(HELD_LIMIT),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("Loading held items failed:", failed.error.message);
    return null;
  }
  const [safetyPosts, safetyComments, otherPosts, otherComments] = results.map((r) => (r.data ?? []) as unknown as HeldRow[]);
  const unique = (rows: HeldRow[]) => [...new Map(rows.map((r) => [r.id, r])).values()];
  const postRows = unique([...safetyPosts, ...otherPosts]);
  const commentRows = unique([...safetyComments, ...otherComments]);

  // Context for comments: their posts, and the visible comments just before each one
  // (read in one go, then matched up here)
  const parentIds = [...new Set(commentRows.map((c) => c.post_id!))];
  type ContextRow = { post_id: string; body: string; author_id: string; created_at: string };
  const [parents, visible] = await Promise.all([
    parentIds.length
      ? adminDb.from("posts").select("id, body, author_id").in("id", parentIds)
      : Promise.resolve({ data: [] as { id: string; body: string; author_id: string }[] }),
    parentIds.length
      ? adminDb
          .from("comments")
          .select("post_id, body, author_id, created_at")
          .in("post_id", parentIds)
          .eq("status", "visible")
          .order("created_at", { ascending: true })
          .limit(CONTEXT_LIMIT)
      : Promise.resolve({ data: [] as ContextRow[] }),
  ]);
  const parentById = new Map((parents.data ?? []).map((p) => [p.id as string, p]));
  const visibleRows = (visible.data ?? []) as ContextRow[];
  const beforeById = new Map(
    commentRows.map((c) => [
      c.id,
      visibleRows.filter((v) => v.post_id === c.post_id && v.created_at < c.created_at).slice(-CONTEXT_COMMENTS),
    ]),
  );

  const everyone = [
    ...postRows.map((r) => r.author_id),
    ...commentRows.map((r) => r.author_id),
    ...(parents.data ?? []).map((p) => p.author_id as string),
    ...[...beforeById.values()].flatMap((list) => list.map((c) => c.author_id)),
  ];
  const [names, links, blocks] = await Promise.all([
    people(everyone),
    photoLinks(postRows.flatMap((p) => (p.image_url ? [p.image_url] : []))),
    blockSummaries([...postRows, ...commentRows].map((r) => r.author_id)),
  ]);

  const toItem = (r: HeldRow, kind: "post" | "comment"): HeldItem => {
    const parent = kind === "comment" ? parentById.get(r.post_id!) : undefined;
    const heldAt = r.moderation_checks?.created_at ?? r.created_at;
    return {
      kind,
      id: r.id,
      body: r.body,
      heldAt,
      waitingMinutes: minutesSince(heldAt),
      category: (r.moderation_checks?.category ?? "ok") as HeldCategory,
      author: names.get(r.author_id) ?? null,
      authorId: r.author_id,
      checkId: r.moderation_checks?.id ?? null,
      authorBlocks: blocks.get(r.author_id) ?? null,
      photo: r.image_url && links.has(r.image_url) ? { url: links.get(r.image_url)!, alt: r.image_alt ?? "" } : null,
      context: parent
        ? {
            post: { body: parent.body as string, author: names.get(parent.author_id as string) ?? null },
            before: (beforeById.get(r.id) ?? []).map((c) => ({
              body: c.body as string,
              author: names.get(c.author_id as string) ?? null,
            })),
          }
        : null,
    };
  };

  const items = [...postRows.map((r) => toItem(r, "post")), ...commentRows.map((r) => toItem(r, "comment"))];
  // Safety first; then the ones waiting longest
  return items.sort(
    (a, b) => Number(b.category === "safety") - Number(a.category === "safety") || a.heldAt.localeCompare(b.heldAt),
  );
}

/** Posts and comments hidden by staff, newest first, with a hidden post's photo. */
export async function getHiddenItems(): Promise<HiddenItem[]> {
  const [posts, comments] = await Promise.all([
    adminDb
      .from("posts")
      .select("id, body, created_at, author_id, image_url, image_alt")
      .eq("status", "hidden")
      .order("created_at", { ascending: false })
      .limit(50),
    adminDb.from("comments").select("id, body, created_at, author_id").eq("status", "hidden").order("created_at", { ascending: false }).limit(50),
  ]);
  const postRows = posts.data ?? [];
  const [names, links] = await Promise.all([
    people([...postRows, ...(comments.data ?? [])].map((r) => r.author_id as string)),
    photoLinks(postRows.flatMap((p) => (p.image_url ? [p.image_url as string] : []))),
  ]);
  const items: HiddenItem[] = [
    ...postRows.map((p) => ({
      kind: "post" as const,
      id: p.id as string,
      body: p.body as string,
      created_at: p.created_at as string,
      author: names.get(p.author_id as string) ?? null,
      photo:
        p.image_url && links.has(p.image_url as string)
          ? { url: links.get(p.image_url as string)!, alt: (p.image_alt as string | null) ?? "" }
          : null,
    })),
    ...(comments.data ?? []).map((c) => ({
      kind: "comment" as const,
      id: c.id as string,
      body: c.body as string,
      created_at: c.created_at as string,
      author: names.get(c.author_id as string) ?? null,
      photo: null,
    })),
  ];
  return items.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** The columns of moderation_actions that make an AdminAction (used here and in audit-log.ts) */
export const ACTION_COLUMNS = "id, created_at, action, kind, admin_id, author_id, content, note";

/** Rows of moderation_actions as AdminActions, with names. The one place this is done. */
export async function toAdminActions(rows: Record<string, unknown>[]): Promise<AdminAction[]> {
  const names = await people(rows.flatMap((r) => [r.admin_id as string | null, r.author_id as string | null]));
  return rows.map((r) => ({
    id: r.id as string,
    created_at: r.created_at as string,
    action: r.action as AdminAction["action"],
    kind: r.kind as AdminAction["kind"],
    admin: names.get(r.admin_id as string) ?? null,
    author: names.get(r.author_id as string) ?? null,
    content: (r.content as string | null) ?? null,
    note: (r.note as string | null) ?? null,
  }));
}

/** The latest admin actions (the full audit log is in audit-log.ts). */
export async function getRecentActions(limit = 15): Promise<AdminAction[]> {
  const { data } = await adminDb
    .from("moderation_actions")
    .select(ACTION_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(limit);
  return toAdminActions(data ?? []);
}

export type ReviewCounts = {
  /** Everything waiting for an admin: held posts and comments, and open reports */
  total: number;
  /** Of those, about someone's safety: held safety signals and "I'm worried someone isn't safe" reports */
  safety: number;
  /** Held posts and comments (safety ones included), and how many of them are safety signals */
  held: number;
  heldSafety: number;
  /** Open reports (safety ones included), and how many are about safety */
  reports: number;
  reportsSafety: number;
  /** Group plan alerts: held edits to a group's plan or notes, and how many are safety */
  groupAlerts: number;
  groupAlertsSafety: number;
  /** Some counts couldn't load: they may be too low (pages say so, never "0 waiting") */
  failed: boolean;
};

/**
 * A group plan alert: something a facilitator or mentor wrote in a group's summary,
 * plan, place or note that the automatic check held (a safety signal, or possibly unkind). It
 * wasn't saved; the text is kept here so staff can see it and follow up.
 */
/**
 * The kinds of automatic-check records shown as "Plan, Private Text and Chat Alerts" on Review:
 * held group plan edits, safety signals in a student's private My Path and
 * group chat messages the check stopped. One list, so the alert list, the
 * counts and "Mark as reviewed" always agree.
 */
export const ALERT_KINDS = ["group", "private", "message"];

export type GroupAlert = {
  id: string;
  createdAt: string;
  waitingMinutes: number;
  category: HeldCategory;
  text: string;
  author: Person;
  /** The group's name, or null if it isn't there any more (or it's private text) */
  group: string | null;
  /** Private text (My Path): only a safety signal brings it here */
  private: boolean;
  /** A group chat message the check stopped: it wasn't sent */
  chat: boolean;
  /** ...in a one-on-one conversation between two students, not a group chat */
  direct: boolean;
};

/** Held group edits not yet reviewed: safety first, then the ones waiting longest. null if they can't load. */
export async function getGroupAlerts(): Promise<GroupAlert[] | null> {
  // Safety alerts load on their own, without our limit of 100 (up to the database's own cap of
  // 1,000 rows), so one isn't cut off the list while the badge counts it (from the review of
  // ). The others: the 100 oldest.
  const waiting = () =>
    adminDb
      .from("moderation_checks")
      .select("id, created_at, category, text, author_id, location, kind")
      .in("kind", ALERT_KINDS)
      .eq("outcome", "held")
      .is("reviewed_at", null)
      .order("created_at", { ascending: true });
  const [safety, others] = await Promise.all([
    waiting().eq("category", "safety"),
    waiting().or("category.is.null,category.neq.safety").limit(100),
  ]);
  const error = safety.error ?? others.error;
  if (error) {
    console.error("Loading group plan alerts failed:", error.message);
    return null;
  }
  const data = [...(safety.data ?? []), ...(others.data ?? [])];
  // The location is "group <id> plan" (or summary, session … note): find the group's name
  const groupId = (location: string | null) => /^group ([0-9a-f-]{36})/i.exec(location ?? "")?.[1] ?? null;
  const groupIds = [...new Set(data.map((c) => groupId(c.location as string | null)).filter((id): id is string => !!id))];
  const [names, groups] = await Promise.all([
    people(data.map((c) => c.author_id as string | null)),
    groupIds.length
      ? adminDb.from("classes").select("id, name").in("id", groupIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const groupName = new Map((groups.data ?? []).map((g) => [g.id as string, g.name as string]));
  return data
    .map((c) => ({
      id: c.id as string,
      createdAt: c.created_at as string,
      waitingMinutes: minutesSince(c.created_at as string),
      category: c.category as HeldCategory,
      text: (c.text as string | null) ?? "",
      author: names.get(c.author_id as string) ?? null,
      group: groupName.get(groupId(c.location as string | null) ?? "") ?? null,
      private: c.kind === "private",
      chat: c.kind === "message",
      direct: c.kind === "message" && ((c.location as string | null) ?? "").startsWith("direct "),
    }));
}

/**
 * How many things are waiting on the Review tab: the badge on "Review" in the menu and tab
 * bar, and "Your next steps" on the admin home page use this, so they always agree.
 * Counted once per page load (cache), however many places show it. Admins only: callers
 * check the role first.
 */
export const getReviewCounts = cache(async (): Promise<ReviewCounts> => {
  const count = { count: "exact" as const, head: true };
  const safetyCheck = "id, moderation_checks!inner(category)";
  const results = await Promise.all([
    adminDb.from("reports").select("id", count).eq("status", "open"),
    adminDb.from("reports").select("id", count).eq("status", "open").eq("reason", "safety"),
    adminDb.from("posts").select("id", count).eq("status", "held"),
    adminDb.from("comments").select("id", count).eq("status", "held"),
    adminDb.from("posts").select(safetyCheck, count).eq("status", "held").eq("moderation_checks.category", "safety"),
    adminDb.from("comments").select(safetyCheck, count).eq("status", "held").eq("moderation_checks.category", "safety"),
    // Group plan alerts
    adminDb.from("moderation_checks").select("id", count).in("kind", ALERT_KINDS).eq("outcome", "held").is("reviewed_at", null),
    adminDb.from("moderation_checks").select("id", count).in("kind", ALERT_KINDS).eq("outcome", "held").is("reviewed_at", null).eq("category", "safety"),
  ]);
  for (const r of results) if (r.error) console.error("Counting Review items failed:", r.error.message);
  const [reports, safetyReports, heldPosts, heldComments, safetyPosts, safetyComments, groupAlerts, groupAlertsSafety] = results.map(
    (r) => r.count ?? 0,
  );
  const held = heldPosts + heldComments;
  const heldSafety = safetyPosts + safetyComments;
  return {
    total: held + reports + groupAlerts,
    safety: safetyReports + heldSafety + groupAlertsSafety,
    held,
    heldSafety,
    reports,
    reportsSafety: safetyReports,
    groupAlerts,
    groupAlertsSafety,
    failed: results.some((r) => r.error),
  };
});
