import { bird, supabase as adminDb } from "@/lib/clients";
import { DEMO_EMAIL_ENDING } from "@/lib/demo";
import { checkContent, type CheckAllowances, type CheckResult } from "@/lib/moderation";

/**
 * Automatic moderation on the server. Every post, comment, message and profile
 * field goes through moderate() before it's saved:
 *  1. The built-in check (src/lib/moderation.ts): sent, held or blocked
 *  2. The Claude check, later (see reviewWithClaude below). Off for now.
 *  3. The result is saved in moderation_checks for the Review tab and the audit
 *     log. The text itself is kept only when it was held or blocked, so staff can review it.
 *  4. Safety signals alert a staff member right away.
 *
 * If saving the result or sending the alert fails, the writer still gets the right answer
 * (a held message stays held). Failures are logged without names, emails or text.
 */

/** "group": a group's summary, plan or Saturday details */
export type ContentKind = "profile" | "post" | "comment" | "message" | "group" | "private";

type Input = {
  text: string;
  kind: ContentKind;
  /** The writer's profile id */
  authorId: string;
  /** The last few messages in the same conversation, oldest first (for pattern checks) */
  recent?: string[];
  /** Which profile field, post or conversation this is, for staff ("bio", a post id…) */
  where?: string;
  /** Group plans and Saturday details only: ordinary links, or a location's address */
  allow?: CheckAllowances;
};

/** The check result, plus the id of the saved record (null if it couldn't be saved), so a
 * post or comment can link to it for the Review tab. */
export type ModerationResult = CheckResult & { checkId: string | null };

export async function moderate(input: Input): Promise<ModerationResult> {
  let result = checkContent(input.text, input.recent, input.allow);

  if (result.outcome === "sent") {
    const ai = await reviewWithClaude(input);
    if (ai) result = ai;
  }

  const checkId = await saveResult(input, result);
  if (result.alertStaff) await alertStaff(checkId, "held");
  return { ...result, checkId };
}

/**
 * THE CLAUDE CHECK PLUGS IN HERE (Settled Plan, Nov 10). Off until the program director confirms
 * Anthropic's data terms and the model (Claude Haiku 5.5 or Claude Opus 5.5) is chosen.
 * When it's turned on:
 *  - One Claude API request per message: the community rules as cached fixed instructions,
 *    plus the last few messages, asking for a structured answer (sent, held or blocked,
 *    a category and a friendly reason)
 *  - If Claude declines to review something, or doesn't answer, the message is HELD, never sent
 *  - Text only: photos are never sent to Claude (organization rule)
 *  - The API key goes in .env.local and Vercel only
 * Returns null to keep the built-in result.
 */
async function reviewWithClaude(input: Input): Promise<CheckResult | null> {
  void input;
  return null;
}

/** Saves the result. Returns the new row's id, or null if it couldn't be saved. */
async function saveResult(input: Input, result: CheckResult): Promise<string | null> {
  const { data, error } = await adminDb
    .from("moderation_checks")
    .insert({
      author_id: input.authorId,
      kind: input.kind,
      location: input.where ?? null,
      outcome: result.outcome,
      category: result.category,
      reason: result.reason,
      // Only kept when staff may need to look at it
      text: result.outcome === "sent" ? null : input.text,
      staff_alerted: result.alertStaff,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Moderation: saving a check result failed:", error.message);
    return null;
  }
  return data.id as string;
}

/**
 * Safety alert: an email telling staff to open the Review tab. It never includes the
 * message, the writer's name or anything else personal: staff read it in the app.
 *
 * Sent when automatic moderation holds a safety signal ("held"), and when someone reports
 * a post or comment with "I'm worried someone isn't safe" ("reported").
 *
 * Who gets it (decided Nov 15): everyone with the admin role. The program director will be an admin,
 * along with anyone they add to the review team later. While the prototype has only demo
 * data, that means the demo admin accounts (@messagebird.dev). Later, possibly a separate
 * "review team" list, if not every admin should get alerts (an open question).
 *
 * By email, Slack AND text (Dec 11). Each one goes out as soon as its setting is there,
 * so none waits for the others; safety alerts ignore quiet hours. The Slack message and the text
 * never include a name or what was written: a text can show on a locked phone screen.
 *  - Slack: SLACK_SAFETY_WEBHOOK_URL, an "incoming webhook" for one private staff channel
 *  - Text: SAFETY_ALERT_SMS_FROM, the Bird number the texts come from (once it's registered with
 *    the phone carriers), sent to each admin with a phone number on their profile
 */
export async function alertStaff(reference: string | null, why: "held" | "reported" | "private") {
  // The short alert for Slack and texts: no names, no words from the post
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const short = `Bright Path safety alert. Please open the Review page${site ? `: https://${site}/admin/review` : " in the Bright Path app"}.`;
  // Slack needs no admin addresses, so it starts right away, whatever the lookup below finds
  const slack = alertSlack(short);

  const { data: admins, error } = await adminDb
    .from("profiles")
    .select("email, phone")
    .eq("role", "admin")
    .eq("is_demo", true)
    .like("email", `%${DEMO_EMAIL_ENDING}`);

  if (error || !admins?.length) {
    console.error("Moderation: no admin to email or text the safety alert to.", error?.message ?? "");
    await slack;
    return;
  }

  // Email and texts go out together, alongside Slack: none waits for another. (Bird calls have
  // the client's time limit, BIRD_LIMIT_MS in src/lib/clients.ts.)
  await Promise.allSettled([slack, alertByEmail(reference, why, admins.map((a) => a.email as string)), alertByText(short, admins.map((a) => a.phone as string | null))]);
}

/** The email part of a safety alert, to every admin */
async function alertByEmail(reference: string | null, why: "held" | "reported" | "private", to: string[]) {
  try {
    await bird.email.send({
      from: { email: "onboarding@messagebird.dev", name: "Bright Path Safety Alert" },
      to,
      subject: "Safety alert: please check the Review tab",
      html:
        (why === "held"
          ? "<p>Something written in Bright Path may mean a student needs help or is in danger. " +
            "It has been held, and nobody else can see it.</p>"
          : why === "private"
            ? "<p>Something a student wrote in their private My Path may mean they need help or are in danger. " +
              "Only they can see it there; it's on the Review tab for a staff member to follow up.</p>"
            : "<p>Someone in Bright Path reported a post or comment because they're worried " +
              "a person isn't safe.</p>") +
        "<p>Please open <strong>Review</strong> in the Bright Path app as soon as you can.</p>" +
        (reference ? `<p>Reference: ${reference}</p>` : ""),
    });
  } catch (err) {
    console.error("Moderation: the safety alert email couldn't be sent:", String(err).slice(0, 200));
  }
}

/** The Slack part of a safety alert, if SLACK_SAFETY_WEBHOOK_URL is set (Dec 11) */
async function alertSlack(text: string) {
  const url = process.env.SLACK_SAFETY_WEBHOOK_URL;
  if (!url) return;
  // Only ever Slack's own address, so a wrong setting can't send the alert somewhere else
  if (!url.startsWith("https://hooks.slack.com/")) {
    console.error("Moderation: SLACK_SAFETY_WEBHOOK_URL isn't a Slack webhook address, so no Slack alert was sent.");
    return;
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("Moderation: the Slack safety alert wasn't accepted:", res.status);
  } catch (err) {
    console.error("Moderation: the Slack safety alert couldn't be sent:", String(err).slice(0, 200));
  }
}

/** The text part of a safety alert, if SAFETY_ALERT_SMS_FROM is set (Dec 11): one text per admin with a phone */
async function alertByText(text: string, phones: (string | null)[]) {
  const from = process.env.SAFETY_ALERT_SMS_FROM;
  const to = [...new Set(phones.filter((p): p is string => !!p?.trim()))];
  if (!from || to.length === 0) return;
  const results = await Promise.allSettled(
    to.map((phone) => bird.sms.send({ from, to: phone, text, category: "transactional" })),
  );
  const failed = results.filter((r) => r.status === "rejected").length;
  // How many failed, never which numbers
  if (failed) console.error(`Moderation: ${failed} of ${to.length} safety alert texts couldn't be sent.`);
}
