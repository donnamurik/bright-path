import { supabase as adminDb } from "@/lib/clients";
import { blockedEitherWay, hiddenPeople } from "@/lib/blocks";
import { cards, type Person } from "@/lib/groups";
import type { Profile } from "@/lib/roles";
import { CHAT_PAGE, withReactions, type ChatMessage } from "@/lib/chat";

/**
 * One-on-one messages between girls (Messages part 2, 15 and 25):
 *  - Only between girls, and both must still be girls: if one becomes, say, a college mentor,
 *    the conversation closes. No private adult-to-girl messages (Settled Plan; mentor rule).
 *  - Off until a girl turns them on, and two girls can message only when BOTH have them on.
 *  - Blocks work both ways: a blocked girl can't be messaged, and their messages
 *    and conversation are hidden from each other.
 *  - Staff can read them (admins can open any conversation, from Review), and the girls are
 *    told so. Text only, no read receipts.
 * The messages are kept in chat_messages with a conversation instead of a group, so the
 * automatic check, Report, Review and admin Remove work the same way as the group chats.
 * Read with the secret key after these checks; the database rules say the same
 * (private.in_direct). Names follow the profile_cards rule (full names, Dec 11).
 */

export type Conversation = {
  id: string;
  other: Person | null;
  last: { body: string; createdAt: string; mine: boolean } | null;
};

export type DirectHome = {
  /** Her own setting */
  on: boolean;
  conversations: Conversation[];
  /** Girls she could start a conversation with: one-on-one messages on, no block either way */
  canStart: Person[];
};

/** Only girls have one-on-one messages (a mentor who is also a girl in the program doesn't) */
export function hasDirectMessages(profile: Pick<Profile, "role">): boolean {
  return profile.role === "student";
}

/** The two girls in the fixed order the database keeps them in */
export function pairOf(one: string, other: string): { girl_a: string; girl_b: string } {
  return one < other ? { girl_a: one, girl_b: other } : { girl_a: other, girl_b: one };
}

function failed(message: string): never {
  console.error("Loading one-on-one messages failed:", message);
  throw new Error("Loading one-on-one messages failed");
}

/** Who's still a girl, and who has one-on-one messages on, of these people */
async function girlSettings(ids: string[]): Promise<Map<string, boolean>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await adminDb.from("profiles").select("id, role, direct_messages_on").in("id", ids);
  if (error) failed(error.message);
  // Only girls are in the map: anyone else (or anyone gone) closes the conversation
  return new Map(
    (data ?? []).filter((p) => p.role === "student").map((p) => [p.id as string, p.direct_messages_on as boolean]),
  );
}

/** Her setting, her conversations (newest first) and who she can start one with. Throws if the database fails. */
export async function getDirectHome(profile: Profile): Promise<DirectHome> {
  const [hidden, mine, girls] = await Promise.all([
    hiddenPeople(profile),
    adminDb
      .from("direct_conversations")
      .select("id, girl_a, girl_b")
      .or(`girl_a.eq.${profile.id},girl_b.eq.${profile.id}`),
    adminDb.from("profiles").select("id").eq("role", "student").eq("direct_messages_on", true).neq("id", profile.id),
  ]);
  if (hidden === null) failed("blocks");
  if (mine.error) failed(mine.error.message);
  if (girls.error) failed(girls.error.message);

  const pairs = (mine.data ?? []).map((c) => ({
    id: c.id as string,
    otherId: (c.girl_a === profile.id ? c.girl_b : c.girl_a) as string,
  }));
  // Hidden: conversations with someone in a block with her, or who isn't a girl any more
  const stillGirls = await girlSettings(pairs.map((c) => c.otherId));
  const conversations = pairs.filter((c) => !hidden.includes(c.otherId) && stillGirls.has(c.otherId));
  // Each conversation's newest message (girls have only a few conversations)
  const latest = await Promise.all(
    conversations.map((c) =>
      adminDb
        .from("chat_messages")
        .select("body, created_at, author_id")
        .eq("conversation_id", c.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
  );
  const startIds = (girls.data ?? []).map((g) => g.id as string).filter((id) => !hidden.includes(id));
  const names = await cards(profile, [...conversations.map((c) => c.otherId), ...startIds]);

  const list = conversations.map((c, i) => {
    if (latest[i].error) failed(latest[i].error!.message);
    const m = latest[i].data;
    return {
      id: c.id,
      other: names.get(c.otherId) ?? null,
      last: m ? { body: m.body as string, createdAt: m.created_at as string, mine: m.author_id === profile.id } : null,
    };
  });
  list.sort((a, b) => (b.last?.createdAt ?? "").localeCompare(a.last?.createdAt ?? ""));
  const talking = new Set(conversations.map((c) => c.otherId));
  return {
    on: profile.direct_messages_on,
    conversations: list,
    canStart: startIds
      .filter((id) => !talking.has(id))
      .flatMap((id) => (names.has(id) ? [names.get(id)!] : []))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export type DirectChat = {
  /** For a girl: the other girl. For an admin: both girls, by name. */
  title: string;
  /** The other girl (for the message box), or null for an admin */
  other: Person | null;
  messages: ChatMessage[];
  /** Both are still girls with one-on-one messages on, so new messages can be sent */
  open: boolean;
};

/**
 * A conversation, if she's one of its two girls (or an admin, reading it for safety). For a
 * girl: hidden (null) if there's a block between them or the other isn't a girl any more.
 * Throws if the database fails.
 */
export async function getDirectChat(profile: Profile, conversationId: string): Promise<DirectChat | null> {
  const { data: c, error } = await adminDb
    .from("direct_conversations")
    .select("id, girl_a, girl_b")
    .eq("id", conversationId)
    .maybeSingle();
  if (error) failed(error.message);
  if (!c) return null;
  const girlA = c.girl_a as string;
  const girlB = c.girl_b as string;
  const isGirl = profile.id === girlA || profile.id === girlB;
  if (!(isGirl && profile.role === "student") && profile.role !== "admin") return null;

  const [hidden, rows, settings] = await Promise.all([
    hiddenPeople(profile),
    adminDb
      .from("chat_messages")
      .select("id, body, created_at, author_id")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(CHAT_PAGE),
    girlSettings([girlA, girlB]),
  ]);
  if (hidden === null) failed("blocks");
  if (rows.error) failed(rows.error.message);
  const otherId = profile.id === girlA ? girlB : girlA;
  // For a girl: a block, or the other no longer being a girl, closes it for her
  if (isGirl && (hidden.includes(otherId) || !settings.has(otherId))) return null;

  const messages = (rows.data ?? []).reverse();
  const names = await cards(profile, [
    girlA,
    girlB,
    ...messages.flatMap((m) => (m.author_id ? [m.author_id as string] : [])),
  ]);
  const name = (id: string) => names.get(id)?.name ?? "someone no longer in the app";
  return {
    title: isGirl ? name(otherId) : `${name(girlA)} and ${name(girlB)}`,
    other: isGirl ? (names.get(otherId) ?? null) : null,
    open: settings.size === 2 && [...settings.values()].every(Boolean),
    messages: await withReactions(
      profile,
      new Set(hidden),
      messages.map((m) => ({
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
 * May this girl send a message in this conversation now? null if she may; otherwise why not,
 * worded so it never gives away a block. Reads only what it needs.
 */
export async function directSendProblem(profile: Profile, conversationId: string): Promise<string | null> {
  const unavailable = "You can't send messages in this conversation right now.";
  if (!hasDirectMessages(profile)) return unavailable;
  const { data: c, error } = await adminDb
    .from("direct_conversations")
    .select("girl_a, girl_b")
    .eq("id", conversationId)
    .maybeSingle();
  if (error) failed(error.message);
  if (!c || (c.girl_a !== profile.id && c.girl_b !== profile.id)) return unavailable;
  const otherId = (c.girl_a === profile.id ? c.girl_b : c.girl_a) as string;
  const [settings, blocked] = await Promise.all([
    girlSettings([profile.id, otherId]),
    blockedEitherWay(profile, { id: otherId, role: "student" }),
  ]);
  if (blocked || !settings.has(otherId)) return unavailable;
  if (!settings.get(profile.id) || !settings.get(otherId)) {
    return "This conversation is closed for now: one of you has turned one-on-one messages off.";
  }
  return null;
}
