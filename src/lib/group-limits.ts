/**
 * Bright Path groups: the kinds of Saturday and the length limits, shared by the
 * server and the edit forms in the browser. No server-only code here. (The database has the
 * same limits: supabase/add-group-pages.sql.)
 */

export const SESSION_KINDS = [
  { kind: "project", label: "Project work" },
  { kind: "workshop", label: "Workshop" },
  { kind: "visit", label: "Site visit" },
] as const;

export type SessionKind = (typeof SESSION_KINDS)[number]["kind"];

export function isSessionKind(value: unknown): value is SessionKind {
  return SESSION_KINDS.some((k) => k.kind === value);
}

export const SUMMARY_LIMIT = 500;
export const PLAN_LIMIT = 10_000;
export const NOTE_LIMIT = 1000;
export const LOCATION_LIMIT = 200;

/**
 * Group chat links: a Slack link (a slack.com address, like a channel or the
 * workspace's invite link) and a WhatsApp group invite (chat.whatsapp.com). The database checks
 * the same (supabase/add-group-links.sql). Only organization-run channels staff can monitor (Nov 29).
 */
export const CHAT_LINK_LIMIT = 300;
const SLACK = /^https:\/\/([a-z0-9-]+\.)?slack\.com\/\S*$/;
const WHATSAPP = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/;

export function isSlackLink(url: string): boolean {
  return url.length <= CHAT_LINK_LIMIT && SLACK.test(url);
}

export function isWhatsAppLink(url: string): boolean {
  return url.length <= CHAT_LINK_LIMIT && WHATSAPP.test(url);
}

/**
 * A pasted link, tidied the way people copy it (from the code review): spaces trimmed, the address
 * part (https://Host) in lower case, and for WhatsApp the "?mode=…" that its share button adds and
 * a trailing slash removed. Then isSlackLink / isWhatsAppLink check it, and the database the same.
 */
export function tidyChatLink(raw: string, kind: "slack" | "whatsapp"): string {
  let url = raw.trim();
  url = url.replace(/^(https?:\/\/[^/?#]+)/i, (host) => host.toLowerCase());
  if (kind === "whatsapp") url = url.replace(/[?#].*$/, "").replace(/\/+$/, "");
  return url;
}
