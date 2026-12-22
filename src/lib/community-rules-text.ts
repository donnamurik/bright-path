/**
 * The community rules everyone agrees to on first login, and "Our Promises", in one place.
 * No server-only code here, so pages and tests can use it.
 *
 * Change the wording here: nothing else needs to change.
 *  - When a change matters (new rules, new promises), add 1 to RULES_VERSION: everyone then
 *    sees the rules again and agrees to the new version.
 *  - Small fixes (a typo) can keep the same version.
 *
 * The rules match what the app really does: who can post, no contact details, the automatic
 * check, Report and Block, suspensions and messages. Written for students 13 to 18: short
 * sentences, plain words (NN/g teen guidelines).
 */

/** The version of the rules people agree to. Add 1 when the rules change in a way that matters. */
export const RULES_VERSION = 2;

/**
 * Our Promises: what every student can count on from the program. It has its own page in
 * everyone's account menu (/promises) and is step 1 of the first-login welcome (/welcome).
 * Each promise is PROMISE_LEAD followed by its words, so the pages can show the shared opening
 * as a small label above the promise in large type.
 */
export const PROMISE_LEAD = "We promise to";
export const PROMISES: string[] = [
  "welcome you exactly as you are.",
  "listen to your ideas and take them seriously.",
  "cheer you on when you try something new, even when it's hard.",
  "keep this a safe and kind place to learn and share.",
  "protect your privacy and your personal details.",
  "connect you with mentors who believe in your goals.",
  "celebrate your growth, at your own pace.",
];

export const PROMISES_INTRO = "Seven promises we make to every student in Bright Path.";
export const WELCOME_INTRO = "We're so glad you're here! Before you start, here's what you can always count on from us.";

export type RulesStep = {
  /** Title case heading (house style) */
  heading: string;
  /** Short sentences, one idea each */
  points: string[];
};

/** The rules, as a few short steps (NN/g: not a long wall of text or a pop-up) */
export const RULES_STEPS: RulesStep[] = [
  {
    heading: "How We Work Together",
    points: ["Show up and give it your full attention.", "Speak with respect, online and in person.", "Ask questions and stay curious.", "Make room for every voice."],
  },
  {
    heading: "Be Kind",
    points: [
      "Celebrate each other, for big steps and small ones.",
      "Share different opinions with care. Focus on ideas, never on people.",
      "Bullying, teasing and put-downs aren't allowed anywhere in the app.",
      "Keep posts about Bright Path: your projects, your questions and your plans.",
      "Every path looks different, and that's a good thing.",
    ],
  },
  {
    heading: "Keep Personal Details Private",
    points: [
      "Never post phone numbers, email or home addresses, social media handles or where you'll be, for yourself or anyone else.",
      "Keep conversations here. Don't invite anyone to another app or to meet in person.",
      "Adults never send you private messages here. Mentors and facilitators talk with you in your group's chat.",
    ],
  },
  {
    heading: "Everything Is Checked",
    points: [
      "Every post, comment and message gets an automatic check before anyone else sees it.",
      "If something might break a rule, a staff member looks at it first, and you see a quick reminder of these rules.",
      "Bright Path staff can read Community, group chats and one-on-one messages, to keep everyone safe.",
    ],
  },
  {
    heading: "If Something Feels Wrong",
    points: [
      "Press Report on any post, comment or message. Only staff see reports.",
      "When you report another student, you can also block them. You stop seeing each other's posts, comments and messages, and they aren't told.",
      "You can always talk to your facilitator, or email the Program Office at programs@example.org.",
      "If you or someone else is in danger right now, call 911. To talk with someone any time, call or text 988.",
    ],
  },
  {
    heading: "If a Rule Is Broken",
    points: [
      "Anything that breaks a rule isn't shown, and you see a reminder of these rules.",
      "If problems keep happening, or something is especially hurtful, staff can pause your posting for a while.",
      "During a pause you can still read everything and use Report. Posting, commenting, reacting and sending messages wait until the pause ends.",
      "Questions? Email the Program Office at programs@example.org.",
    ],
  },
];

/** A short note for the adults in Bright Path, shown after the steps */
export const ADULTS_NOTE: RulesStep = {
  heading: "For Parents, Facilitators and Mentors",
  points: [
    "These rules apply to everyone in Bright Path, adults included.",
    "Parents can read posts in their child's groups.",
    "Mentors join their group's chat once both clearance steps are complete, and never message a student privately.",
  ],
};

/** Has this person agreed to the current version of the rules? */
export function rulesAccepted(profile: { rules_version: number | null }): boolean {
  return (profile.rules_version ?? 0) >= RULES_VERSION;
}

/**
 * Pages anyone may open before agreeing: the two welcome steps (/welcome, then /rules), and
 * logging in or out. Every other page sends a logged-in person who hasn't agreed to /welcome.
 */
export function rulesExempt(path: string | null): boolean {
  if (!path) return false;
  return (
    path === "/welcome" || path === "/rules" || path === "/login" || path.startsWith("/login/") || path.startsWith("/auth/")
  );
}

/**
 * Where to go after agreeing (?next=): only a page on this site, never the rules page, logging
 * in, or an address that could lead to another site ("//example.com"). Otherwise null (home).
 */
export function safeNext(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  if (rulesExempt(next) || next.startsWith("/api/")) return null;
  return next;
}

/** The request header the proxy (src/lib/supabase/proxy.ts) uses to say which page is open */
export const PATH_HEADER = "x-app-path";
