import { cache } from "react";
import { after } from "next/server";
import { nudge } from "@/lib/live";
import { supabase as adminDb } from "@/lib/clients";
import { getAuthors } from "@/lib/community";
import { deliveryGroup, type DeliveryGroup } from "@/lib/messages";
import type { Profile } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import type { AudienceOptions } from "@/lib/parent-notice-limits";


/** How long a parent message stays marked "New" after they first see it */
const NEW_FOR_MS = 15 * 60 * 1000;
export { NOTICE_BODY_LIMIT, NOTICE_TITLE_LIMIT, type AudienceOptions } from "@/lib/parent-notice-limits";
import { isNoticeReaction, NOTICE_REACTIONS, type NoticeReaction } from "@/lib/parent-notice-limits";

/**
 * Staff-to-parent messages, "From the Bright Path Team".
 *  - One-way: facilitators and admins send (never mentors); parents read. No replies in the app.
 *  - To one group's parents (facilitators: only their own groups), all Bright Path parents
 *    (admins only), or one student's family.
 *  - The parents it went to are saved when it's sent, so "Seen by 12 of 15" stays right.
 *  - Read and written with the secret key, after checking who is asking (tables in
 *    supabase/add-parent-notices.sql; the browser can only read, by the rules in policies.sql).
 */

/** Who can send them: facilitators ("instructor" in the code) and admins */
export function canSendParentNotices(role: Profile["role"]): boolean {
  return role === "instructor" || role === "admin";
}

export type Audience =
  | { kind: "group"; classId: string }
  | { kind: "all" }
  | { kind: "family"; studentId: string };

/** One column of rows matching these ids. Throws if the database fails (a slow one says so). */
async function pick(table: string, column: string, match: string, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const { data, error } = await adminDb.from(table).select(column).in(match, ids);
  if (error) {
    throwIfTimedOut();
    throw new Error(`Loading ${table} failed: ${error.message}`);
  }
  return [...new Set((data as unknown as Record<string, string>[]).map((r) => r[column]))];
}

/** The groups this person may message parents of: a facilitator's own groups; every group for admins */
async function sendableGroups(profile: Profile): Promise<{ id: string; name: string }[]> {
  let query = adminDb.from("classes").select("id, name").eq("kind", "career").order("name");
  if (profile.role !== "admin") {
    const ids = await pick("class_instructors", "class_id", "instructor_id", [profile.id]);
    if (ids.length === 0) return [];
    query = query.in("id", ids);
  }
  const { data, error } = await query;
  if (error) {
    throwIfTimedOut();
    throw new Error(`Loading groups failed: ${error.message}`);
  }
  return (data ?? []) as { id: string; name: string }[];
}

/** Students this person may message the family of: in their groups (admins: any student), with a parent linked */
async function sendableStudents(profile: Profile, groupIds: string[]): Promise<string[]> {
  const students =
    profile.role === "admin"
      ? await adminDb
          .from("profiles")
          .select("id")
          .eq("role", "student")
          .then(({ data, error }) => {
            if (error) {
              throwIfTimedOut();
              throw new Error(`Loading students failed: ${error.message}`);
            }
            return (data ?? []).map((r) => r.id as string);
          })
      : await pick("enrollments", "student_id", "class_id", groupIds);
  const withParents = new Set(await pick("guardian_links", "student_id", "student_id", students));
  return students.filter((id) => withParents.has(id));
}

/** What the "To" list offers this person (only facilitators and admins call it) */
export async function audienceOptions(profile: Profile): Promise<AudienceOptions> {
  const groups = await sendableGroups(profile);
  const studentIds = await sendableStudents(
    profile,
    groups.map((g) => g.id),
  );
  const names = await getAuthors(profile, studentIds);
  const families = studentIds
    .flatMap((id) => {
      const g = names.get(id);
      return g ? [{ studentId: id, label: `${g.first_name} ${g.last_name}’s family` }] : [];
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return { groups, families, canSendAll: profile.role === "admin" };
}

/**
 * The parents a message to this audience goes to, or null if this person may not send to it
 * (checked again here: the form's list isn't trusted).
 */
export async function parentsFor(profile: Profile, audience: Audience): Promise<string[] | null> {
  if (!canSendParentNotices(profile.role)) return null;
  if (audience.kind === "all") {
    if (profile.role !== "admin") return null;
    const { data, error } = await adminDb.from("profiles").select("id").eq("role", "parent");
    if (error) {
      throwIfTimedOut();
      throw new Error(`Loading parents failed: ${error.message}`);
    }
    return (data ?? []).map((r) => r.id as string);
  }
  const groups = await sendableGroups(profile);
  if (audience.kind === "group") {
    if (!groups.some((g) => g.id === audience.classId)) return null;
    const students = await pick("enrollments", "student_id", "class_id", [audience.classId]);
    return pick("guardian_links", "parent_id", "student_id", students);
  }
  const students = await sendableStudents(
    profile,
    groups.map((g) => g.id),
  );
  if (!students.includes(audience.studentId)) return null;
  return pick("guardian_links", "parent_id", "student_id", [audience.studentId]);
}

/**
 * How many messages a parent hasn't seen yet, for the black number on Messages and the notice on
 * their home page (Nov 28). Looked up once per page visit. 0 if the lookup fails: a missing
 * number is better than a broken menu.
 */
export const unseenNoticeCount = cache(async (parentId: string): Promise<number> => {
  const { count, error } = await adminDb
    .from("parent_notice_recipients")
    .select("notice_id", { count: "exact", head: true })
    .eq("parent_id", parentId)
    .is("seen_at", null);
  if (error) {
    console.error("Counting unseen parent messages failed:", error.message);
    return 0;
  }
  return count ?? 0;
});

export type ParentNotice = {
  id: string;
  title: string;
  body: string;
  created_at: string;
  senderName: string;
  /** Not seen before, or first seen in the last 15 minutes: shown as "New" */
  isNew: boolean;
  /** Their own reaction (Dec 10), or null */
  reaction: NoticeReaction | null;
};

/**
 * A parent's messages, newest first. The ones they hadn't seen are marked seen now (they're
 * opening their Messages page with them on screen), but still show "New" this time.
 * Skipped while an admin uses "View as" (markSeen false), so viewing never changes "Seen by".
 */
export async function noticesForParent(parentId: string, { markSeen }: { markSeen: boolean }): Promise<ParentNotice[]> {
  const { data, error } = await adminDb
    .from("parent_notice_recipients")
    .select("seen_at, reaction, parent_notices(id, title, body, created_at, author_id)")
    .eq("parent_id", parentId);
  if (error) {
    throwIfTimedOut();
    throw new Error(`Loading parent messages failed: ${error.message}`);
  }
  type Row = {
    seen_at: string | null;
    reaction: string | null;
    parent_notices: { id: string; title: string; body: string; created_at: string; author_id: string | null } | null;
  };
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.parent_notices);
  const senders = await adminDb
    .from("profiles")
    .select("id, first_name, last_name")
    .in("id", [...new Set(rows.flatMap((r) => (r.parent_notices!.author_id ? [r.parent_notices!.author_id] : [])))]);
  if (senders.error) {
    throwIfTimedOut();
    throw new Error(`Loading senders' names failed: ${senders.error.message}`);
  }
  const senderName = new Map(
    ((senders.data ?? []) as { id: string; first_name: string; last_name: string }[]).map((s) => [s.id, `${s.first_name} ${s.last_name}`]),
  );

  // Marked seen only once everything has loaded, so a slow page never counts as "seen"
  throwIfTimedOut();
  const unseen = rows.filter((r) => !r.seen_at).map((r) => r.parent_notices!.id);
  if (markSeen && unseen.length > 0) {
    const { error: seenError } = await adminDb
      .from("parent_notice_recipients")
      .update({ seen_at: new Date().toISOString() })
      .eq("parent_id", parentId)
      .in("notice_id", unseen)
      .is("seen_at", null);
    if (seenError) console.error("Marking parent messages seen failed:", seenError.message);
    // Live updates: staff's open Sent page shows "Seen by"
    else after(() => nudge([{ parentsSent: true }]));
  }

  return rows
    .map((r) => {
      const n = r.parent_notices!;
      return {
        id: n.id,
        title: n.title,
        body: n.body,
        created_at: n.created_at,
        senderName: (n.author_id && senderName.get(n.author_id)) || "The Bright Path Team",
        // Still "New" for 15 minutes after they first see it, so a live update while they're reading
        // doesn't take the label away
        isNew: !r.seen_at || Date.now() - Date.parse(r.seen_at) < NEW_FOR_MS,
        reaction: isNoticeReaction(r.reaction) ? r.reaction : null,
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export type SentNotice = {
  id: string;
  title: string;
  body: string;
  created_at: string;
  to: string;
  senderName: string;
  total: number;
  seen: number;
  /** The parents who haven't seen it yet, with full names (parents are adults, not students) */
  notSeen: { id: string; name: string }[];
  /** Email copies by delivery status, or null if it wasn't emailed */
  email: Record<DeliveryGroup, number> | null;
  /** Reactions (Dec 10): how many of each, and who reacted (staff only see this page) */
  reactions: { kind: NoticeReaction; count: number }[];
  reactedBy: { id: string; name: string; kind: NoticeReaction }[];
};

/**
 * Messages sent to parents, newest first, with "Seen by": admins see all; a facilitator sees
 * the ones they sent and the ones to their groups' parents (the same as the database rule).
 */
export async function sentNotices(profile: Profile, limit = 30): Promise<SentNotice[]> {
  let query = adminDb
    .from("parent_notices")
    .select("id, title, body, created_at, audience, class_id, student_id, emailed, author_id, classes(name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (profile.role !== "admin") {
    const groups = (await sendableGroups(profile)).map((g) => g.id);
    query = groups.length > 0 ? query.or(`author_id.eq.${profile.id},class_id.in.(${groups.join(",")})`) : query.eq("author_id", profile.id);
  }
  const { data, error } = await query;
  if (error) {
    throwIfTimedOut();
    throw new Error(`Loading sent parent messages failed: ${error.message}`);
  }
  type Row = {
    id: string;
    title: string;
    body: string;
    created_at: string;
    audience: "group" | "all" | "family";
    class_id: string | null;
    student_id: string | null;
    emailed: boolean;
    author_id: string | null;
    classes: { name: string } | { name: string }[] | null;
  };
  const notices = (data ?? []) as unknown as Row[];
  if (notices.length === 0) return [];

  const { data: recipientRows, error: recipientError } = await adminDb
    .from("parent_notice_recipients")
    .select("notice_id, parent_id, seen_at, reaction, messages(status)")
    .in(
      "notice_id",
      notices.map((n) => n.id),
    );
  if (recipientError) {
    throwIfTimedOut();
    throw new Error(`Loading who saw parent messages failed: ${recipientError.message}`);
  }
  type Recipient = {
    notice_id: string;
    parent_id: string;
    seen_at: string | null;
    reaction: string | null;
    messages: { status: string | null } | { status: string | null }[] | null;
  };
  const recipients = (recipientRows ?? []) as unknown as Recipient[];

  const people = await getAuthors(profile, [
    ...new Set([
      ...recipients.map((r) => r.parent_id),
      ...notices.flatMap((n) => [n.author_id, n.student_id].filter((id): id is string => !!id)),
    ]),
  ]);
  const name = (id: string | null) => {
    const p = id ? people.get(id) : undefined;
    return p ? `${p.first_name} ${p.last_name}` : null;
  };

  return notices.map((n) => {
    const mine = recipients.filter((r) => r.notice_id === n.id);
    const group = Array.isArray(n.classes) ? n.classes[0] : n.classes;
    const to =
      n.audience === "all"
        ? "All Bright Path parents"
        : n.audience === "group"
          ? `${group?.name ?? "A group"} parents`
          : `${name(n.student_id) ?? "A student"}’s family`;
    let email: SentNotice["email"] = null;
    if (n.emailed) {
      email = { delivered: 0, on_the_way: 0, failed: 0 };
      for (const r of mine) {
        const m = Array.isArray(r.messages) ? r.messages[0] : r.messages;
        if (m) email[deliveryGroup(m.status)] += 1;
      }
    }
    return {
      id: n.id,
      title: n.title,
      body: n.body,
      created_at: n.created_at,
      to,
      senderName: name(n.author_id) ?? "A former staff member",
      total: mine.length,
      seen: mine.filter((r) => r.seen_at).length,
      notSeen: mine
        .filter((r) => !r.seen_at)
        .flatMap((r) => {
          const parentName = name(r.parent_id);
          return parentName ? [{ id: r.parent_id, name: parentName }] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
      email,
      reactions: NOTICE_REACTIONS.map((k) => ({ kind: k.kind, count: mine.filter((r) => r.reaction === k.kind).length })).filter((k) => k.count > 0),
      reactedBy: mine
        .flatMap((r) => {
          const parentName = name(r.parent_id);
          return parentName && isNoticeReaction(r.reaction) ? [{ id: r.parent_id, name: parentName, kind: r.reaction }] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  });
}
