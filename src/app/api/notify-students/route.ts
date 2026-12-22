import { bird, sendFailure, supabase } from "@/lib/clients";
import { LIMITS, overLimit, SLOW_DOWN } from "@/lib/rate-limit";
import { profileWithRole } from "@/lib/roles";
import { hideContacts } from "@/lib/text";
import { isDemoEmail } from "@/lib/demo";
import { isSendableNewsKind } from "@/lib/news-kinds";
import { isQuietHoursNow } from "@/lib/program-days";
import { QUIET_HOURS_SHORT } from "@/lib/quiet-hours";
import { TEXTS_READY } from "@/lib/alert-rules";

// Until 10DLC registration, texts must use one of Bird's built-in templates.
// If this one ever fails, switch the slug to "bird_otp_verification".
// When our own wording is allowed, the text is for announcements only (the sign-up system
// sends the session reminders), doesn't open with their name and doesn't say "reply here".
const SMS_TEMPLATE_SLUG = "bird_appointment_reminder";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
  );

// What the facilitator sees after sending: names only, never the email address or phone
// number (decided Nov 23; admins see those in the Message Log)
type Result = { name: string; channel: "email" | "sms"; status?: string; error?: string };

// One row for the message log
type LogRow = {
  student_name: string;
  channel: "email" | "sms";
  recipient: string;
  subject: string | null;
  bird_id: string | null;
  status: string;
  error: string | null;
};

export async function POST(request: Request) {
    // 0. Only logged-in instructors and admins may send
  const sender = await profileWithRole(["admin"]);
  if (!sender) {
    return Response.json({ error: "Please log in as an admin." }, { status: 401 });
  }

  // 1. Read what the instructor chose on the page
  const body = await request.json().catch(() => ({}));
  const sendEmail = body.sendEmail === true;
  const sendSms = body.sendSms === true;
  const subject = String(body.subject ?? "").trim();
  const message = String(body.message ?? "").trim();
  const classTime = String(body.classTime ?? "");
  const postToNews = body.postToNews === true && sendEmail;
  // Which kind of News post (Nov 28); anything unexpected is an announcement
  const newsKind = isSendableNewsKind(body.newsKind) ? body.newsKind : "announcement";

  // Texts wait for the carrier registration and a text choice in Notification Settings
  if (sendSms && !TEXTS_READY) {
    return Response.json({ error: "Text messages are coming soon. Please send by email." }, { status: 400 });
  }
  if (!sendEmail && !sendSms) {
    return Response.json({ error: "Choose email, text, or both." }, { status: 400 });
  }
  if (sendEmail && (!subject || !message)) {
    return Response.json({ error: "Email needs a subject and message." }, { status: 400 });
  }
  if (postToNews && (subject.length > 120 || message.length > 2000)) {
    return Response.json(
      { error: "To post in News, keep the subject to 120 characters and the message to 2,000." },
      { status: 400 },
    );
  }
  if (sendSms && !classTime) {
    return Response.json({ error: "Text reminders need a class date and time." }, { status: 400 });
  }
  // Quiet hours: no texts at night, during school hours or during Bright Path
  if (sendSms && (await isQuietHoursNow())) {
    return Response.json(
      { error: `Texts can't be sent during quiet hours (${QUIET_HOURS_SHORT}). Send by email, or try again later.` },
      { status: 400 },
    );
  }

  // Rate limit: a few bulk sends an hour per admin, counted only once the request
  // passes its checks (code review)
  if (await overLimit(`send:${sender.id}`, LIMITS.sendPerAdmin, sender.email)) {
    return Response.json({ error: SLOW_DOWN }, { status: 429 });
  }

  // 2. The students in the app who get emails or texts (their own Notification Settings;
  // until Nov 28 this read the old test "students" table)
  const { data: students, error } = await supabase
    .from("profiles")
    .select("id, first_name, email, email_opt_in, phone, sms_opt_in")
    .eq("role", "student")
    // PROTOTYPE: demo accounts only (project rule: demo data only), like the alerts and safety emails
    .eq("is_demo", true)
    .or("email_opt_in.eq.true,sms_opt_in.eq.true");

  if (error) {
    return Response.json({ error: `Database error: ${error.message}` }, { status: 500 });
  }

  // 3. Send each student what they've agreed to receive, and note each one for the log
  const results: Result[] = [];
  const log: LogRow[] = [];

  for (const s of students) {
    if (sendEmail && s.email_opt_in && isDemoEmail(s.email)) {
      try {
        const msg = await bird.email.send({
          from: { email: "onboarding@messagebird.dev", name: "Student Notifications" },
          to: [s.email],
          subject,
          html: `<p>Hi ${escapeHtml(s.first_name)},</p><p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>`,
        });
        results.push({ name: s.first_name, channel: "email", status: msg.status });
        log.push({ student_name: s.first_name, channel: "email", recipient: s.email,
                   subject, bird_id: msg.id, status: msg.status, error: null });
      } catch (err) {
        results.push({ name: s.first_name, channel: "email", error: hideContacts(sendFailure(err))! });
        log.push({ student_name: s.first_name, channel: "email", recipient: s.email,
                   subject, bird_id: null, status: "failed_to_send", error: sendFailure(err) });
      }
    }

    if (sendSms && s.sms_opt_in && s.phone) {
      try {
        const msg = await bird.sms.send({
          to: s.phone,
          template: {
            slug: SMS_TEMPLATE_SLUG,
            language: "en",
            parameters: { date_time: classTime },
          },
        });
        results.push({ name: s.first_name, channel: "sms", status: msg.status });
        log.push({ student_name: s.first_name, channel: "sms", recipient: s.phone,
                   subject: null, bird_id: msg.id, status: msg.status, error: null });
      } catch (err) {
        results.push({ name: s.first_name, channel: "sms", error: hideContacts(sendFailure(err))! });
        log.push({ student_name: s.first_name, channel: "sms", recipient: s.phone,
                   subject: null, bird_id: null, status: "failed_to_send", error: sendFailure(err) });
      }
    }
  }

  // 4. Save everything to the message log in one go
  if (log.length > 0) {
    const { error: logError } = await supabase.from("messages").insert(log);
    if (logError) console.error("Could not save message log:", logError.message);
  }

  // 5. Also post it in News for everyone, if the admin asked to
  let postedToNews = false;
  if (postToNews) {
    const { error: newsError } = await supabase
      .from("news")
      .insert({ kind: newsKind, title: subject, body: message, class_id: null, author_id: sender.id });
    if (newsError) console.error("Could not post the announcement to News:", newsError.message);
    else postedToNews = true;
  }

  return Response.json({ results, postedToNews });
}





