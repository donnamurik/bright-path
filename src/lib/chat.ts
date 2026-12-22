import { supabase as adminDb } from "@/lib/clients";
import { connectedClassIds } from "@/lib/connections";
import { hiddenPeople } from "@/lib/blocks";
import { untrainedMentors } from "@/lib/community";
import { cards, groupFields, type Person } from "@/lib/groups";
import { mentorCleared, type Profile } from "@/lib/roles";
import { CHAT_REACTIONS, type ChatReactionKind, type ChatReactionSummary } from "@/lib/chat-limits";

/**
 * Group chats (Messages part 1): one chat for each Bright Path
 * group, for its students, its facilitators and its cleared mentors; admins can read every chat.
 * Parents aren't in group chats. Text only. Mentors reach students only here, where staff can
 * always read it (the in-app version of "email their program email address with programs@ copied").
 * Read with the secret key after these checks; the database rules (chat_messages) say the same.
 * Names follow the profile_cards rule, like Community (a documented exception).
 */

/** How many of the latest messages a chat shows */
export const CHAT_PAGE = 50;

export type ChatGroup = {
  id: string;
  name: string;
  /** The group's career field, for its color (color pass 3), or null */
  field: string | null;
  /** career, peer or team: with the field, its color (groupColor, Dec 19) */
  kind: string | null;
  /** The newest message, for the list in Messages (null: no messages yet). person: the sender's
   *  name card for their picture (names, role and avatar only, like the chat itself) */
  last: { body: string; createdAt: string; author: string | null; person: Person | null } | null;
};

export type ChatMessage = {
  id: string;
  body: string;
  createdAt: string;
  authorId: string | null;
  author: Person | null;
  /** Reactions, in the order they're shown; only the ones someone used */
  reactions: ChatReactionSummary[];
};

/**
 * The groups whose chats this person can open (all for admins); none for parents or uncleared
 * mentors. Includes their morning peer group (Dec 16), whose chat works like any group chat.
 */
export async function chatGroupIds(profile: Profile): Promise<string[] | null> {
  if (profile.role === "parent" || !mentorCleared(profile)) return [];
  return connectedClassIds(profile, { includeMentees: false, kinds: "all" });
}

/**
 * People whose messages they don't see: anyone in a block with them, and mentors
 * whose clearance isn't complete, like Community. Admins see everyone. The database
 * rule says the same (private.chat_author_visible). null if it can't be worked out.
 */
export async function hiddenAuthors(profile: Profile): Promise<Set<string> | null> {
  const [blocked, uncleared] = await Promise.all([hiddenPeople(profile), untrainedMentors(profile)]);
  if (blocked === null || uncleared === null) return null;
  return new Set([...blocked, ...uncleared]);
}

/** How many of the newest messages, across all their groups, the chat list looks through for previews */
const PREVIEW_WINDOW = 500;

/** May this person open (and, unless read-only, write in) this group's chat? */
export async function canOpenChat(profile: Profile, classId: string): Promise<boolean> {
  const ids = await chatGroupIds(profile);
  return ids === null || ids.includes(classId);
}

/** This person's group chats, by name, each with its newest message they may see. Throws if the database fails. */
export async function getChatGroups(profile: Profile): Promise<ChatGroup[]> {
  const ids = await chatGroupIds(profile);
  if (ids !== null && ids.length === 0) return [];
  let q = adminDb.from("classes").select("id, name, cluster, kind").order("name");
  if (ids !== null) q = q.in("id", ids);
  const { data: groups, error } = await q;
  if (error) failed(error.message);
  const list = (groups ?? []) as { id: string; name: string; cluster: string | null; kind: string | null }[];
  if (list.length === 0) return [];

  // The newest messages of all their groups in one go, to find each group's newest that they may see
  const [hidden, latest, fields] = await Promise.all([
    hiddenAuthors(profile),
    adminDb
      .from("chat_messages")
      .select("class_id, body, created_at, author_id")
      .in("class_id", list.map((g) => g.id))
      .order("created_at", { ascending: false })
      .limit(PREVIEW_WINDOW),
    groupFields(list),
  ]);
  if (hidden === null) failed("hidden people");
  if (latest.error) failed(latest.error.message);
  const rows = latest.data ?? [];
  const firstVisible = list.map(
    (g) => rows.find((m) => m.class_id === g.id && !hidden.has(m.author_id as string)) ?? null,
  );
  const names = await cards(
    profile,
    firstVisible.flatMap((m) => (m?.author_id ? [m.author_id as string] : [])),
  );
  return list.map((g, i) => {
    const m = firstVisible[i];
    const person = m?.author_id ? (names.get(m.author_id as string) ?? null) : null;
    return {
      id: g.id,
      name: g.name,
      field: fields.get(g.id) ?? null,
      kind: g.kind ?? null,
      last: m
        ? {
            body: m.body as string,
            createdAt: m.created_at as string,
            author: person?.name ?? null,
            person,
          }
        : null,
    };
  });
}

/**
 * A group's chat: its name and newest messages (oldest first, for reading top to bottom),
 * without anyone they blocked or who blocked them. null if they can't open it.
 * Throws if the database fails.
 */
export async function getChat(
  profile: Profile,
  classId: string,
): Promise<{ name: string; field: string | null; kind: string | null; messages: ChatMessage[] } | null> {
  const [allowed, group, rows, hidden] = await Promise.all([
    canOpenChat(profile, classId),
    adminDb.from("classes").select("name, cluster, kind").eq("id", classId).maybeSingle(),
    adminDb
      .from("chat_messages")
      .select("id, body, created_at, author_id")
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .limit(CHAT_PAGE),
    hiddenAuthors(profile),
  ]);
  if (!allowed) return null;
  if (group.error) failed(group.error.message);
  if (rows.error) failed(rows.error.message);
  if (hidden === null) failed("hidden people");
  if (!group.data) return null;
  const visible = (rows.data ?? []).filter((m) => !hidden.has(m.author_id as string)).reverse();
  const [names, fields] = await Promise.all([
    cards(profile, visible.flatMap((m) => (m.author_id ? [m.author_id as string] : []))),
    groupFields([{ id: classId, cluster: (group.data.cluster as string | null) ?? null }]),
  ]);
  return {
    name: group.data.name as string,
    field: fields.get(classId) ?? null,
    kind: (group.data.kind as string | null) ?? null,
    messages: await withReactions(
      profile,
      hidden,
      visible.map((m) => ({
        id: m.id as string,
        body: m.body as string,
        createdAt: m.created_at as string,
        authorId: (m.author_id as string | null) ?? null,
        author: m.author_id ? (names.get(m.author_id as string) ?? null) : null,
      })),
    ),
  };
}

/**
 * Adds each message's reactions. Only the person who wrote a message sees how many
 * reactions it got and who reacted (like Community's rule that nobody else sees a
 * count to compare). On anyone else's message they see only their own reaction. Reactions by people
 * they don't see (a block either way, an uncleared mentor: the same hidden list as the messages)
 * aren't counted. If they can't load, the messages still show, without reactions.
 */
export async function withReactions(
  profile: Profile,
  hidden: Set<string>,
  messages: Omit<ChatMessage, "reactions">[],
): Promise<ChatMessage[]> {
  const ids = messages.map((m) => m.id);
  const none = messages.map((m) => ({ ...m, reactions: [] }));
  if (ids.length === 0) return none;
  const { data, error } = await adminDb.from("chat_reactions").select("message_id, person_id, kind").in("message_id", ids);
  if (error) {
    console.error("Loading chat reactions failed:", error.message);
    return none;
  }
  const rows = (data ?? []).filter((r) => !hidden.has(r.person_id as string)) as {
    message_id: string;
    person_id: string;
    kind: ChatReactionKind;
  }[];
  if (rows.length === 0) return none;
  // Names only for the people who reacted to their own messages: nobody else's are shown to them
  const ownIds = new Set(messages.filter((m) => m.authorId === profile.id).map((m) => m.id));
  const reactors = rows.filter((r) => ownIds.has(r.message_id) && r.person_id !== profile.id).map((r) => r.person_id);
  const names = await cards(profile, [...new Set(reactors)]).catch((err) => {
    console.error("Loading the names of people who reacted failed:", String(err).slice(0, 200));
    return null;
  });
  if (!names) return none;
  return messages.map((m) => {
    const mine = rows.filter((r) => r.message_id === m.id);
    if (m.authorId !== profile.id) {
      // Someone else's message: only their own reaction, with no count and no names
      const own = mine.find((r) => r.person_id === profile.id);
      return { ...m, reactions: own ? [{ kind: own.kind, count: 0, mine: true, names: [] }] : [] };
    }
    const reactions = CHAT_REACTIONS.flatMap((k) => {
      const who = mine.filter((r) => r.kind === k.kind);
      if (who.length === 0) return [];
      const me = who.some((r) => r.person_id === profile.id);
      const others = who
        .filter((r) => r.person_id !== profile.id)
        .map((r) => names.get(r.person_id)?.name ?? "Someone no longer in the app");
      return [{ kind: k.kind, count: who.length, mine: me, names: me ? ["You", ...others] : others }];
    });
    return { ...m, reactions };
  });
}

/** A message they can see (for Report): in a chat they can open, by someone with no block either way. */
export async function findVisibleMessage(profile: Profile, messageId: string) {
  const { data } = await adminDb
    .from("chat_messages")
    .select("id, class_id, conversation_id, author_id, body")
    .eq("id", messageId)
    .maybeSingle();
  if (!data) return null;
  if (data.class_id) {
    if (!(await canOpenChat(profile, data.class_id as string))) return null;
  } else {
    // A one-on-one message: one of its two students, or an admin
    const { data: c } = await adminDb
      .from("direct_conversations")
      .select("student_a, student_b")
      .eq("id", data.conversation_id as string)
      .maybeSingle();
    if (!c || (profile.role !== "admin" && c.student_a !== profile.id && c.student_b !== profile.id)) return null;
  }
  const hidden = await hiddenAuthors(profile);
  if (hidden === null || hidden.has(data.author_id as string)) return null;
  return {
    id: data.id as string,
    classId: (data.class_id as string | null) ?? null,
    conversationId: (data.conversation_id as string | null) ?? null,
    authorId: (data.author_id as string | null) ?? null,
    body: data.body as string,
  };
}

/** Where a message goes: a group's chat, or a one-on-one conversation */
export type ChatPlace = { classId: string } | { conversationId: string };

/**
 * The latest few messages, oldest first, for the automatic check's conversation patterns: in a
 * group chat, their own; in a one-on-one conversation, both students' (the conversation itself).
 */
export async function recentChatMessages(place: ChatPlace, authorId: string, count: number): Promise<string[]> {
  let q = adminDb.from("chat_messages").select("body");
  q = "classId" in place ? q.eq("class_id", place.classId).eq("author_id", authorId) : q.eq("conversation_id", place.conversationId);
  const { data } = await q.order("created_at", { ascending: false }).limit(count);
  return (data ?? []).map((m) => m.body as string).reverse();
}

function failed(message: string): never {
  console.error("Loading group chats failed:", message);
  throw new Error("Loading group chats failed");
}
