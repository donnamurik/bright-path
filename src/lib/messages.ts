import { bird, supabase as adminDb } from "@/lib/clients";
import { isRealDay, localMidnight, nextDay, readPage } from "@/lib/local-dates";

/**
 * The message log (part 3): the texts and emails sent through Bird from the
 * "Send an Announcement" page, saved in the messages table. Shared by that page (its
 * Message History) and the admin Message Log page. Read with the secret key, after the
 * caller has checked who's asking. It holds email addresses and phone numbers: admins only
 * on the Message Log.
 */

/** Statuses that mean it didn't arrive */
export const FAILED_STATUSES = ["bounced", "rejected", "failed", "expired", "complained", "failed_to_send"];

/** Once a message reaches one of these, it won't change, so Bird isn't asked again */
export const FINAL_STATUSES = new Set(["delivered", ...FAILED_STATUSES]);

/** The three groups shown on the Message Log: delivered, still on the way, or failed */
export const DELIVERY_GROUPS = [
  { group: "delivered", label: "Delivered" },
  { group: "on_the_way", label: "On the way" },
  { group: "failed", label: "Failed" },
] as const;

export type DeliveryGroup = (typeof DELIVERY_GROUPS)[number]["group"];

/** A missing status (Bird didn't send one) counts as on the way */
export function deliveryGroup(status: string | null): DeliveryGroup {
  if (status === "delivered") return "delivered";
  if (status && FAILED_STATUSES.includes(status)) return "failed";
  return "on_the_way"; // accepted, queued, sent, or no status yet: not final
}

/** Not delivered or failed, including no status at all (for database filters) */
const NOT_FINAL = `status.is.null,status.not.in.(${[...FINAL_STATUSES].join(",")})`;

/** How many Bird requests run at the same time when checking for updates */
const BIRD_AT_ONCE = 5;

/**
 * The longest "Check for Updates" keeps starting new checks: if Bird is slow, it
 * stops after this, and the rest are checked next time, so nobody waits minutes.
 */
const CHECK_FOR_UPDATES_LIMIT_MS = 30_000;

export const CHANNELS = [
  { channel: "email", label: "Email" },
  { channel: "sms", label: "Text" },
] as const;

export type Channel = (typeof CHANNELS)[number]["channel"];

/**
 * Asks Bird for the latest status of the most recent messages that aren't finished yet (the
 * 50 newest UNFINISHED ones, so an older one still on the way is checked too), a few at a time,
 * and saves any that changed. A message Bird doesn't know about yet (just sent) is skipped and
 * checked again next time. Returns how many changed.
 */
export async function refreshStatuses(limit = 50): Promise<number> {
  const { data: rows, error } = await adminDb
    .from("messages")
    .select("id, channel, bird_id, status")
    .not("bird_id", "is", null)
    .or(NOT_FINAL)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Database error: ${error.message}`);

  const checkOne = async (m: (typeof rows)[number]): Promise<boolean> => {
    try {
      const latest = m.channel === "email" ? await bird.email.get(m.bird_id) : await bird.sms.get(m.bird_id);
      if (!latest.status || latest.status === m.status) return false;
      const { error: saveError } = await adminDb
        .from("messages")
        .update({ status: latest.status, status_updated_at: new Date().toISOString() })
        .eq("id", m.id);
      if (saveError) console.error("Saving a message status failed:", saveError.message);
      return !saveError;
    } catch {
      return false; // Bird may not have the result yet (especially right after sending). Next time.
    }
  };

  let changed = 0;
  const stopAt = Date.now() + CHECK_FOR_UPDATES_LIMIT_MS;
  for (let i = 0; i < rows.length && Date.now() < stopAt; i += BIRD_AT_ONCE) {
    const results = await Promise.all(rows.slice(i, i + BIRD_AT_ONCE).map(checkOne));
    changed += results.filter(Boolean).length;
  }
  return changed;
}

// ---------------------------------------------------------------------------------------
// The admin Message Log
// ---------------------------------------------------------------------------------------

export const MESSAGE_PAGE_SIZE = 50;

export type MessageFilters = {
  channel: Channel | null;
  group: DeliveryGroup | null;
  /** YYYY-MM-DD, in Eastern time */
  from: string | null;
  to: string | null;
  page: number;
};

/** Reads the filters from the page's address (?channel=…&status=…&from=…&to=…&page=…), ignoring anything invalid. */
export function readMessageFilters(params: Record<string, string | undefined>): MessageFilters {
  return {
    channel: CHANNELS.find((c) => c.channel === params.channel)?.channel ?? null,
    group: DELIVERY_GROUPS.find((g) => g.group === params.status)?.group ?? null,
    from: isRealDay(params.from) ? params.from : null,
    to: isRealDay(params.to) ? params.to : null,
    page: readPage(params.page),
  };
}

export type LoggedMessage = {
  id: string;
  created_at: string;
  name: string | null;
  channel: Channel;
  recipient: string;
  subject: string | null;
  /** null if Bird didn't send one (counts as on the way) */
  status: string | null;
  error: string | null;
};

/** One page of the log, newest first, with all the filters. null if it couldn't load. */
export async function getMessageLog(f: MessageFilters): Promise<{ rows: LoggedMessage[]; more: boolean } | null> {
  let query = adminDb.from("messages").select("id, created_at, student_name, channel, recipient, subject, status, error");
  // The channel and date filters: the same as in getDeliveryTotals, so the totals match the list
  if (f.channel) query = query.eq("channel", f.channel);
  if (f.from) query = query.gte("created_at", localMidnight(f.from));
  if (f.to) query = query.lt("created_at", localMidnight(nextDay(f.to)));
  if (f.group === "delivered") query = query.eq("status", "delivered");
  if (f.group === "failed") query = query.in("status", FAILED_STATUSES);
  if (f.group === "on_the_way") query = query.or(NOT_FINAL);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .range((f.page - 1) * MESSAGE_PAGE_SIZE, f.page * MESSAGE_PAGE_SIZE); // one extra, to know if there's more
  if (error) {
    console.error("Loading the message log failed:", error.message);
    return null;
  }
  return {
    rows: data.slice(0, MESSAGE_PAGE_SIZE).map((m) => ({
      id: m.id as string,
      created_at: m.created_at as string,
      name: (m.student_name as string | null) ?? null,
      channel: m.channel as Channel,
      recipient: m.recipient as string,
      subject: (m.subject as string | null) ?? null,
      status: (m.status as string | null) ?? null,
      error: (m.error as string | null) ?? null,
    })),
    more: data.length > MESSAGE_PAGE_SIZE,
  };
}

export type DeliveryTotals = Record<Channel, Record<DeliveryGroup, number>>;

/**
 * How many were delivered, are on the way, or failed, for texts and emails, with the channel
 * and date filters (not the status filter, so all three groups always show). Counted in the
 * database, so it's right however many there are. null if it couldn't load.
 */
export async function getDeliveryTotals(f: MessageFilters): Promise<DeliveryTotals | null> {
  const count = async (channel: Channel, group: DeliveryGroup) => {
    let query = adminDb.from("messages").select("id", { count: "exact", head: true }).eq("channel", channel);
    // The date filters: the same as in getMessageLog
    if (f.from) query = query.gte("created_at", localMidnight(f.from));
    if (f.to) query = query.lt("created_at", localMidnight(nextDay(f.to)));
    if (group === "delivered") query = query.eq("status", "delivered");
    if (group === "failed") query = query.in("status", FAILED_STATUSES);
    if (group === "on_the_way") query = query.or(NOT_FINAL);
    const { count: n, error } = await query;
    if (error) throw new Error(error.message);
    return n ?? 0;
  };
  try {
    const [ed, eo, ef, sd, so, sf] = await Promise.all([
      count("email", "delivered"),
      count("email", "on_the_way"),
      count("email", "failed"),
      count("sms", "delivered"),
      count("sms", "on_the_way"),
      count("sms", "failed"),
    ]);
    return { email: { delivered: ed, on_the_way: eo, failed: ef }, sms: { delivered: sd, on_the_way: so, failed: sf } };
  } catch (e) {
    console.error("Counting messages failed:", (e as Error).message);
    return null;
  }
}
