/**
 * Automatic moderation: the built-in check.
 * Every post, comment, message and profile field goes through checkContent() on the
 * server before anyone else sees it. (src/lib/moderate.ts runs it, saves the result for
 * the Review tab and alerts staff.)
 *
 * Three outcomes:
 *  - sent:    fine, it goes through
 *  - held:    "This is being checked": a staff member looks before anyone sees it
 *  - blocked: not allowed, with a friendly reason so the writer can change it
 *
 * Checked in this order, so the most serious thing wins:
 *  1. Safety signals (self-harm or danger): held, and a staff member is alerted right away
 *  2. Contact details or moving to other apps: blocked
 *  3. Inappropriate language, including disguised spellings (b@d, b a d, baaad): blocked
 *  4. Unkind words: held for a staff check (they're sometimes fine, so a person decides)
 *  5. Conversation patterns: the new text together with the last few messages, so a phone
 *     number or a word split across several messages is still caught: held
 *
 * This file only looks at text. It never sends anything anywhere, and it has no
 * database access, so it's quick to test (tests/moderation.unit.spec.ts).
 * The word lists are in src/lib/moderation-words.ts.
 */

import { RESOURCES_PHRASE } from "./help-text";
import { BLOCKED_WORDS, SAFETY_PHRASES, UNKIND_PHRASES, UNKIND_WORDS } from "./moderation-words";

export type Outcome = "sent" | "held" | "blocked";
/** "check": held because the Claude check couldn't give an answer (src/lib/moderate.ts) */
export type Category = "ok" | "safety" | "contact" | "language" | "unkind" | "pattern" | "check";

export type CheckResult = {
  outcome: Outcome;
  category: Category;
  /** What the writer sees, in plain language (null when it's sent) */
  reason: string | null;
  /** True for safety signals: a staff member is alerted right away */
  alertStaff: boolean;
};

/** How many earlier messages are checked together with a new one */
export const PATTERN_WINDOW = 5;

/**
 * The community rules in one line: shown automatically with anything held for a check (added
 * where the writer sees the message, not stored with the check, so the wording can change)
 * (instead of staff sending a warning). A reminder, not an accusation, because staff may find
 * it's fine and allow it. Placeholder wording.
 */
export const RULES_REMINDER =
  "A reminder of our community rules: be kind, keep it about Bright Path, and keep personal details private.";

/**
 * What the writer sees when something is held: the safety message, or "being checked" plus the
 * reminder. No reminder when only the automatic check couldn't finish: nothing points to a broken rule.
 */
export function heldNotice(check: { category: string; reason: string | null }): string {
  if (check.category === "safety") return check.reason ?? REASONS.safety;
  return check.category === "check" ? REASONS.held : `${REASONS.held} ${RULES_REMINDER}`;
}

/**
 * What the writer sees.
 * SAFETY is placeholder wording, to be approved before launch. A safety
 * message never gets the rules reminder: sharing that they're struggling isn't breaking a rule.
 */
export const REASONS = {
  safety:
    `Thank you for sharing this. A staff member will reach out to you soon. If you're in danger right now, call 911. To talk to someone any time, call or text 988, or find more people to talk to on ${RESOURCES_PHRASE}.`,
  language: "Please choose different words. That language isn't allowed in Bright Path.",
  held: "This is being checked by a staff member before anyone else sees it.",
  // Students' photos: every one is checked by a person
  photo: "Thanks for sharing! A staff member checks every photo before anyone else sees it.",
} as const;

const SENT: CheckResult = { outcome: "sent", category: "ok", reason: null, alertStaff: false };

// ---------------------------------------------------------------------------------------
// Contact details
// ---------------------------------------------------------------------------------------

/**
 * What a check may allow, for text written by staff and mentors about a group:
 *  - links: ordinary web links in a group's plan and Saturday notes (never social media sites)
 *  - addresses: a street address in a Saturday's location (a company hosting a site visit)
 * Everything else is still checked. Students' posts, comments and messages allow neither.
 */
export type CheckAllowances = { links?: boolean; addresses?: boolean };

const CONTACT_CHECKS: { test: RegExp; reason: string; kind?: "link" | "address" }[] = [
  {
    // 10 or more digits, allowing spaces, dots, dashes and brackets between them
    test: /(?:\d[\s().-]*){10,}/,
    reason: "Phone numbers can't be shared here, to keep everyone safe.",
  },
  {
    // Also spelled-out ones like "maya at gmail dot com"
    test: /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[a-z0-9.-]+\s*(?:\.|\(dot\)|\[dot\])\s*[a-z]{2,}|\bat\s+(?:gmail|yahoo|outlook|hotmail|icloud|aol|proton(?:mail)?)\b/i,
    reason: "Email addresses can't be shared here, to keep everyone safe.",
  },
  {
    test: /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|net|org|io|me|co|gg|ly|tv|app)\b/i,
    reason: "Links can't be shared here.",
    kind: "link",
  },
  {
    // Links to social media and chat apps: never allowed, even where other links are
    // (plus link shorteners, which can hide where a link really goes, and LinkedIn: connections
    // stay outside the app for now)
    test: /\b(?:instagram|tiktok|snapchat|facebook|discord|whatsapp|telegram|twitter|threads|x|linkedin|youtube)\.com\b|\b(?:instagr\.am|t\.me|wa\.me|discord\.gg|fb\.me|youtu\.be|bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|linktr\.ee|lnkd\.in|is\.gd|rb\.gy|cutt\.ly)\b/i,
    reason: "Links to social media can't be shared here. Connect with people in the app.",
  },
  {
    // A house number followed by a street word ("123 NW 5th Ave", "45 Ocean Drive")
    test: /\b\d{1,6}\s+(?:[nsew]{1,2}\s+)?(?:\w+\s+){0,3}(?:street|st|avenue|ave|road|rd|drive|dr|lane|ln|court|ct|boulevard|blvd|way|terrace|ter|place|pl|circle|cir|highway|hwy)\b/i,
    reason: "Home addresses can't be shared here, to keep everyone safe.",
    kind: "address",
  },
  {
    // Social media handles and "add me / follow me / dm me" requests
    test: /(?:^|\s)@[a-z0-9_.]{2,}|\b(?:snap(?:chat)?|insta(?:gram)?|ig|tiktok|tik tok|discord|whatsapp|telegram|kik|facebook|fb|twitter|x\.com|threads)\s*[:@]|\b(?:add|follow|dm|message|text|hmu)\s+me\s+(?:on|at|@)\b/i,
    reason: "Social media handles can't be shared here. Connect with people in the app.",
  },
];

/** A web link, for looking past it where links are allowed */
const ANY_LINK = /\bhttps?:\/\/\S+|\bwww\.\S+/gi;

function contactReason(text: string, allow: CheckAllowances = {}): string | null {
  // Where links are allowed, the other checks look past them, so a link with a long number in
  // it (a meeting link, a document id) isn't taken for a phone number. The social media check
  // always reads the whole text.
  const withoutLinks = allow.links ? text.replace(ANY_LINK, " ") : text;
  for (const { test, reason, kind } of CONTACT_CHECKS) {
    if (kind === "link" && allow.links) continue;
    if (kind === "address" && allow.addresses) continue;
    const social = !kind && reason.startsWith("Links to social media");
    if (test.test(social ? text : withoutLinks)) return reason;
  }
  return null;
}

// ---------------------------------------------------------------------------------------
// Undoing disguised spellings
// ---------------------------------------------------------------------------------------

/** Numbers and symbols people use in place of letters */
const LOOKALIKES: Record<string, string> = {
  "@": "a", "4": "a", "3": "e", "1": "i", "!": "i", "|": "i",
  "0": "o", "$": "s", "5": "s", "7": "t", "+": "t", "8": "b", "9": "g",
};

/** Characters that can be part of a disguised word (letters, numbers, look-alikes, *) */
const WORDISH = "\\p{L}\\p{N}@$!|+*";

/** Lowercase, without accents (é → e) or apostrophes (I'm → im) */
function plain(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’‘`]/g, "");
}

/** "b a d", "b.a.d" and "b-a-d" become "bad" (single characters with gaps between them) */
function joinSpacedLetters(text: string): string {
  const spaced = new RegExp(`(?<![${WORDISH}])(?:[${WORDISH}][\\s._,-]+){2,}[${WORDISH}](?![${WORDISH}])`, "gu");
  return text.replace(spaced, (run) => run.replace(/[\s._,-]+/g, ""));
}

function undoLookalikes(word: string): string {
  return [...word].map((c) => LOOKALIKES[c] ?? c).join("");
}

/**
 * The word without punctuation at its edges: "die!" → "die", "kys!!" → "kys".
 * Inside a word these symbols are look-alikes (sh!t), but at the edges they're usually
 * punctuation. A leading $ or @ is kept, because "$hit" and "@ss" are common disguises.
 * (Without this, "I want to die!" would go through unchecked.)
 */
function trimEdges(word: string): string {
  return word.replace(/^[!|+*]+/u, "").replace(/[!|+$@*]+$/u, "");
}

/** Every way to read one word: as written, and with stretched letters shortened (baaad → bad, baad) */
function readings(word: string): string[] {
  const w = undoLookalikes(word);
  return [...new Set([w, w.replace(/(\p{L})\1{2,}/gu, "$1"), w.replace(/(\p{L})\1{2,}/gu, "$1$1")])];
}

/** Endings that still count as the same word (swear → swears, swearing) */
const ENDINGS = ["", "s", "es", "er", "ers", "ing", "in", "ed", "y", "ty", "head", "heads", "face"];

function matchesListWord(reading: string, list: readonly string[]): boolean {
  if (reading.includes("*")) {
    // f*ck: a * stands for one hidden letter
    const pattern = new RegExp(`^${reading.replace(/[^\p{L}*]/gu, "").replace(/\*/g, "\\p{L}")}$`, "u");
    return list.some((w) => pattern.test(w));
  }
  return list.some((w) =>
    w.endsWith("=") // "=" at the end: that exact word only
      ? reading === w.slice(0, -1)
      : reading.startsWith(w) && ENDINGS.includes(reading.slice(w.length)),
  );
}

/**
 * The plain text two ways: as written, and with every word's edges trimmed
 * ("i want to die!" → "i want to die", "s h i t!" → "s h i t")
 */
function plainVersions(text: string): string[] {
  const p = plain(text);
  return [p, p.replace(new RegExp(`[${WORDISH}]+`, "gu"), trimEdges)];
}

/** All the words in the text, read every way (also with spaced-out letters joined) */
function wordReadings(text: string): string[] {
  const split = new RegExp(`[^${WORDISH}]+`, "u");
  const words = plainVersions(text).flatMap((v) => [...v.split(split), ...joinSpacedLetters(v).split(split)]);
  return [...new Set(words.filter(Boolean).flatMap(readings))];
}

/**
 * The text as plain words with single spaces, for finding phrases ("kill myself"), read
 * four ways: as written or with word edges trimmed (die! → die), and stretched letters
 * shortened to one (sooo → so) or two (killll → kill).
 */
function phraseTexts(text: string): string[] {
  return plainVersions(text).flatMap((v) => {
    const words = joinSpacedLetters(v).split(new RegExp(`[^${WORDISH}]+`, "u")).filter(Boolean).map(undoLookalikes);
    return ["$1", "$1$1"].map((keep) => ` ${words.map((w) => w.replace(/(\p{L})\1{2,}/gu, keep)).join(" ")} `);
  });
}

function hasPhrase(text: string, phrases: readonly string[]): boolean {
  const texts = phraseTexts(text);
  return phrases.some((phrase) => texts.some((t) => t.includes(` ${phrase} `)));
}

function hasWord(text: string, list: readonly string[]): boolean {
  return wordReadings(text).some((r) => matchesListWord(r, list));
}

// ---------------------------------------------------------------------------------------
// The check
// ---------------------------------------------------------------------------------------

/** Checks one piece of text on its own. */
function checkOne(text: string, allow: CheckAllowances = {}): CheckResult {
  if (hasPhrase(text, SAFETY_PHRASES)) {
    return { outcome: "held", category: "safety", reason: REASONS.safety, alertStaff: true };
  }
  const contact = contactReason(text.normalize("NFKC"), allow);
  if (contact) return { outcome: "blocked", category: "contact", reason: contact, alertStaff: false };
  if (hasWord(text, BLOCKED_WORDS)) {
    return { outcome: "blocked", category: "language", reason: REASONS.language, alertStaff: false };
  }
  if (hasWord(text, UNKIND_WORDS) || hasPhrase(text, UNKIND_PHRASES)) {
    return { outcome: "held", category: "unkind", reason: REASONS.held, alertStaff: false };
  }
  return SENT;
}

/**
 * Checks new text, together with the last few messages in the same conversation
 * (oldest first). Empty text is fine.
 */
export function checkContent(text: string, recent: string[] = [], allow: CheckAllowances = {}): CheckResult {
  if (!text.trim()) return SENT;

  const alone = checkOne(text, allow);
  if (alone.outcome !== "sent") return alone;

  // Conversation patterns: something split across messages ("555", "555", "0123")
  const earlier = recent.filter((m) => m.trim()).slice(-PATTERN_WINDOW);
  if (earlier.length === 0) return SENT;
  const together = checkOne([...earlier, text].join("\n"), allow);
  if (together.outcome === "sent") return SENT;
  if (together.category === "safety") return together; // still alert staff
  return { outcome: "held", category: "pattern", reason: REASONS.held, alertStaff: false };
}
