"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PageHeading } from "@/app/page-heading";
import { KIND_LABEL, SENDABLE_NEWS_KINDS, type SendableNewsKind } from "@/lib/news-kinds";
import { TEXTS_READY } from "@/lib/alert-rules";

// Names only, never the email address or phone number (decided Nov 23)
type Result = { name: string; channel: "email" | "sms"; status?: string; error?: string };

/** "Sent: 4 emails and 1 text. 1 couldn't be sent." (names and statuses are in the Message Log) */
function sentSummary(results: Result[]): string {
  if (results.length === 0) return "No opted-in students for the channels you chose, so nothing was sent.";
  const ok = results.filter((r) => !r.error);
  const count = (channel: Result["channel"], one: string, many: string) => {
    const n = ok.filter((r) => r.channel === channel).length;
    return n === 0 ? null : `${n} ${n === 1 ? one : many}`;
  };
  const parts = [count("email", "email", "emails"), count("sms", "text", "texts")].filter(Boolean);
  const failed = results.length - ok.length;
  const sent = parts.length > 0 ? `Sent: ${parts.join(" and ")}.` : "Nothing could be sent.";
  return failed > 0 ? `${sent} ${failed} couldn’t be sent.` : sent;
}

// Shared look for text boxes
const field =
  "mt-1 block w-full rounded border border-grey px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

/**
 * The send form. The page around it (page.tsx) checks who you are first. The history of what was
 * sent is on its own page, the admin Message Log (/admin/messages), not under the form (Nov 28).
 */
export function SendForm() {
  const [sendEmail, setSendEmail] = useState(true);
  const [sendSms, setSendSms] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [classTime, setClassTime] = useState("");
  const [postToNews, setPostToNews] = useState(true); // announcements also go to News
  const [newsKind, setNewsKind] = useState<SendableNewsKind>("announcement"); // which kind of News post (Nov 28)
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [postedToNews, setPostedToNews] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!confirm("Send to all opted-in students?")) return;

    setSending(true);
    setError(null);
    setResults(null);

    try {
      const res = await fetch("/api/notify-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sendEmail,
          sendSms,
          subject,
          message,
          postToNews: sendEmail && postToNews,
          newsKind,
          classTime: classTime ? new Date(classTime).toISOString() : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setResults(data.results);
      setPostedToNews(data.postedToNews === true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="Announcements"
        title="Send an Announcement"
        description="Each student only receives the channels they’ve opted in to."
      />

      <form onSubmit={handleSend} className="mt-8 grid gap-5">
        <fieldset className="flex gap-6 rounded border border-grey px-4 py-3">
          <legend className="px-1 font-bold text-ink">Send by</legend>
          <label className="flex items-center gap-2 text-ink">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            Email
          </label>
          {/* Texts come back when they're ready (TEXTS_READY in src/lib/alert-rules.ts) */}
          {TEXTS_READY ? (
            <label className="flex items-center gap-2 text-ink">
              <input
                type="checkbox"
                checked={sendSms}
                onChange={(e) => setSendSms(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              Text message
            </label>
          ) : (
            <span className="text-ink/80">Text messages are coming soon.</span>
          )}
        </fieldset>

        {sendEmail && (
          <>
            <label className="font-bold text-ink">
              Email subject
              <input value={subject} onChange={(e) => setSubject(e.target.value)} required className={field} />
            </label>
            <label className="font-bold text-ink">
              Email message
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                rows={6}
                className={field}
              />
            </label>
            {/* The email's subject and message also become a News post for everyone */}
            <div className="flex min-h-11 items-start gap-3 text-ink">
              <input
                id="post-to-news"
                type="checkbox"
                checked={postToNews}
                onChange={(e) => setPostToNews(e.target.checked)}
                aria-describedby="news-hint"
                className="mt-1 h-5 w-5 accent-brand"
              />
              <div>
                <label htmlFor="post-to-news" className="font-bold">
                  Also post this in News
                </label>
                <p id="news-hint" className="text-sm text-ink/80">
                  Everyone will see it on the News page, using the subject as the title.
                </p>
              </div>
            </div>
            {/* Which kind of News post (Nov 28): a closure sent by text also shows under Closures */}
            {postToNews && (
              <div>
                <label htmlFor="news-kind" className="font-bold text-ink">
                  Show it in News as
                </label>
                <select
                  id="news-kind"
                  value={newsKind}
                  onChange={(e) => setNewsKind(e.target.value as SendableNewsKind)}
                  className={field}
                >
                  {SENDABLE_NEWS_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABEL[k].one}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}

        {sendSms && (
          <label className="font-bold text-ink">
            Class date and time (for the text reminder)
            <input
              type="datetime-local"
              value={classTime}
              onChange={(e) => setClassTime(e.target.value)}
              required
              className={field}
            />
          </label>
        )}

        <button
          type="submit"
          disabled={sending || (!sendEmail && !sendSms)}
          className="justify-self-start rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? "Sending…" : "Send"}
        </button>
      </form>

      {error && <p className="mt-6 font-bold text-cranberry">Error: {error}</p>}

      {/* One line after sending, not a list (Nov 28): the details are in the Message Log */}
      {results && (
        <p role="status" className="mt-8 rounded border border-teal bg-cream p-3 text-ink">
          <span className="font-bold">{sentSummary(results)}</span>
          {postedToNews && " Also posted in News."}
        </p>
      )}

      {/* The history is on its own page (Nov 28), so this page stays about sending */}
      <p className="mt-6">
        <Link
          href="/admin/messages"
          className="inline-flex min-h-11 items-center font-bold text-ink underline decoration-brand decoration-2 underline-offset-4"
        >
          See the Message Log
        </Link>
      </p>
    </>
  );
}
