import type { Metadata } from "next";
import { linkButton } from "@/app/ui-styles";
import Link from "next/link";
import { Megaphone, UsersRound, MessageCircle } from "lucide-react";
import { Suspense } from "react";
import { LiveRefresh } from "@/app/live-refresh";
import { liveTopic } from "@/lib/live";
import { getProgramChatLinks } from "@/lib/group-links";
import { getChatGroups } from "@/lib/chat";
import { getDirectHome, type DirectHome } from "@/lib/direct";
import { DirectMessagesSwitch } from "./chat-controls";
import { startConversation } from "./actions";
import { PROGRAM_OFFICE_EMAIL } from "@/lib/contacts";
import { formatPostTime } from "@/lib/community";
import { groupColor } from "@/lib/field-colors";
import { PersonPicture } from "@/app/person-picture";
import { getCurrentProfile, mentorCleared, requireAnyRole, type Profile } from "@/lib/roles";
import { canSendParentNotices, noticesForParent } from "@/lib/parent-notices";
import { NoticeReactions } from "./notice-reactions";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { TrainingNotice } from "@/app/training-notice";

export const metadata: Metadata = { title: "Messages · Bright Path" };

/**
 * The Slack and WhatsApp buttons: brand color with large white bold text and a chat icon
 * (Dec 1, white on red passes contrast only as large text), opening in a new tab. No Slack
 * or WhatsApp logos (Dec 1).
 */
const outsideButton = "inline-flex min-h-12 items-center gap-2 rounded bg-brand px-5 py-2 text-xl font-bold text-white hover:bg-ink";

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Messages (part 1):
 *  - Group Chats: one per Bright Path group, for its students, facilitators and cleared mentors;
 *    admins can open every chat. Parents aren't in group chats.
 *  - One-on-one messages between students (part 2): off until they turn them on, and only
 *    with students who have them on too; blocks work both ways.
 *  - Contact the Program Office: an email to the official address, for every role.
 * Parents aren't in group chats or one-on-one messages, so they see only the Program Office
 * (Nov 28: the group chat note and the students' description aren't for parents).
 * No private adult-to-student messages (the mentor contact rule).
 * Color pass 3: each group chat has a top edge in its group's color and the last sender's
 * picture; each conversation the other student's picture. Pictures are decorative: names show.
 */
type SearchParams = Promise<{ direct?: string }>;

export default function MessagesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading eyebrow="Bright Path" title="Messages" />
      <Suspense fallback={<LoadingStatus />}>
        <Messages searchParams={searchParams} />
      </Suspense>
      <ProgramOffice />
    </main>
  );
}

async function Messages({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "parent", "instructor", "mentor", "admin"]);
  const { direct: problem } = await searchParams;

  // The line under the heading, for who's reading (it's inside the login check, so it can depend on the role)
  if (profile.role === "parent") return <ParentInbox profile={profile} />;
  if (!mentorCleared(profile)) {
    return (
      <>
        <p className="mt-2 text-ink">Your group chats, and how to reach the Program Office.</p>
        <TrainingNotice />
      </>
    );
  }

  const [groups, direct, me, program] = await Promise.all([
    getChatGroups(profile).catch(() => null),
    profile.role === "student" ? getDirectHome(profile).catch(() => null) : Promise.resolve(undefined),
    getCurrentProfile(),
    getProgramChatLinks(profile),
  ]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not "no chats"

  return (
    <>
      <p className="mt-2 text-ink">
        {profile.role === "student"
          ? "Your group chats, one-on-one messages with other students, and how to reach the Program Office."
          : "Your group chats, and how to reach the Program Office."}
      </p>
      {canSendParentNotices(profile.role) && <SendCards admin={profile.role === "admin"} />}
      <section aria-labelledby="chats-heading" className="mt-8">
        <h2 id="chats-heading" className="font-display text-2xl font-black text-ink">
          Group Chats
        </h2>
        <p className="mt-2 text-ink">
          A chat for each Bright Path group, with its facilitators and mentors. Staff can read every chat, and every message
          is checked to keep everyone safe.
        </p>
        {groups === null ? (
          <p role="alert" className="mt-4 font-bold text-ink">
            Your group chats couldn&rsquo;t load right now. Please refresh the page in a minute.
          </p>
        ) : groups.length === 0 ? (
          <p className="mt-4 text-ink">
            {profile.role === "student"
              ? "You’re not in a group yet. Your group’s chat will show here once a facilitator adds you."
              : "You’re not part of a group yet, so there are no chats to show."}
          </p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {groups.map((g) => (
              <li
                key={g.id}
                className={`rounded-lg border border-t-[6px] border-grey/40 bg-white p-4 text-ink ${groupColor(g.kind, g.field).top}`}
              >
                <Link href={`/messages/group/${g.id}`} className={link + " inline-flex min-h-11 items-center text-lg"}>
                  {g.name}
                </Link>
                {g.last ? (
                  <div className="mt-1 flex items-start gap-3">
                    {g.last.person && <PersonPicture person={g.last.person} size="sm" />}
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm">
                        <span className="font-bold">{g.last.author ?? "Someone"}:</span> {g.last.body}
                      </p>
                      <p className="text-sm text-ink/80">
                        <time dateTime={g.last.createdAt}>{formatPostTime(g.last.createdAt)}</time>
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-sm">Open the chat to see messages, or say hello!</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {(program.slack || program.whatsapp) && (
        <section aria-labelledby="outside-heading" className="mt-10 rounded-lg border border-grey/40 bg-white p-5">
          <h2 id="outside-heading" className="font-display text-xl font-black text-ink">
            Bright Path Outside the App
          </h2>
          <p className="mt-2 text-ink">
            Example Youth Organization channels for everyone in Bright Path. Staff can see them, and the community rules
            apply there too.
          </p>
          <ul className="mt-3 flex flex-wrap gap-3">
            {program.slack && (
              <li>
                <a href={program.slack} target="_blank" rel="noopener noreferrer" className={outsideButton}>
                  <MessageCircle aria-hidden="true" className="size-5 shrink-0" />
                  Open Bright Path on Slack
                  <span aria-hidden="true"> ↗</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            )}
            {program.whatsapp && (
              <li>
                <a href={program.whatsapp} target="_blank" rel="noopener noreferrer" className={outsideButton}>
                  <MessageCircle aria-hidden="true" className="size-5 shrink-0" />
                  Open the Bright Path WhatsApp group
                  <span aria-hidden="true"> ↗</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            )}
          </ul>
        </section>
      )}

      {direct !== undefined && <OneOnOne home={direct} problem={problem} readOnly={!!me?.viewingAs} />}

    </>
  );
}

/**
 * The one place staff send from (Nov 28): big cards at the top of Messages, not links at
 * the bottom. Admins: Send an Announcement (email and text) and Message Parents; facilitators:
 * Message Parents. Each history is on its own page, linked underneath.
 */
function SendCards({ admin }: { admin: boolean }) {
  const card =
    "flex min-h-24 items-start gap-4 rounded-lg border border-t-8 border-grey/40 bg-white p-5 text-ink hover:bg-cream focus-visible:bg-cream";
  return (
    <section aria-labelledby="send-heading" className="mt-8">
      <h2 id="send-heading" className="font-display text-2xl font-black text-ink">
        Send
      </h2>
      <ul className={`mt-4 grid gap-4 ${admin ? "sm:grid-cols-2" : ""}`}>
        {admin && (
          <li>
            <Link href="/instructor" className={`${card} border-t-brand`}>
              <Megaphone aria-hidden="true" className="mt-1 size-7 shrink-0 text-brand" />
              <span>
                <span className="block font-display text-xl font-black">Send an Announcement</span>
                <span className="mt-1 block">Email and text the students.</span>
              </span>
            </Link>
          </li>
        )}
        <li>
          <Link href="/messages/parents" className={`${card} border-t-teal`}>
            <UsersRound aria-hidden="true" className="mt-1 size-7 shrink-0 text-teal" />
            <span>
              <span className="block font-display text-xl font-black">Message Parents</span>
              <span className="mt-1 block">One-way messages, with who has read them.</span>
            </span>
          </Link>
        </li>
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-6">
        {admin && (
          <Link href="/admin/messages" className={link + " inline-flex min-h-11 items-center"}>
            Message Log
          </Link>
        )}
        <Link href="/messages/parents/sent" className={link + " inline-flex min-h-11 items-center"}>
          Sent to parents
        </Link>
      </p>
    </section>
  );
}

/**
 * Parents: "From the Bright Path Team", one-way messages from facilitators and
 * admins, newest first. Opening this page marks them seen (for the sender's "Seen by"), except
 * while an admin uses "View as". No replies: the Program Office box below has the email.
 */
async function ParentInbox({ profile }: { profile: Profile }) {
  const viewingAs = (await getCurrentProfile())?.viewingAs ?? null;
  const notices = await noticesForParent(profile.id, { markSeen: viewingAs === null });
  throwIfTimedOut();
  return (
    <>
      <p className="mt-2 text-ink">Messages from the Bright Path team, and how to reach the Program Office.</p>
      {/* Live updates: a new message from the team appears without a refresh */}
      <LiveRefresh topic={liveTopic({ parent: profile.id })} times={notices.map((n) => n.created_at)} />
      <section aria-labelledby="team-heading" className="mt-8">
        <h2 id="team-heading" className="font-display text-2xl font-black text-ink">
          From the Bright Path Team
        </h2>
        {notices.length === 0 ? (
          <p className="mt-2 text-ink">No messages yet. When your child&rsquo;s facilitators send one, it shows here.</p>
        ) : (
          <ul className="mt-4 grid gap-4">
            {notices.map((n) => (
              <li key={n.id}>
                <article
                  aria-labelledby={`team-${n.id}`}
                  className="rounded-lg border border-t-8 border-grey/40 border-t-teal bg-white p-5"
                >
                  <h3 id={`team-${n.id}`} className="flex flex-wrap items-center gap-2 font-display text-xl font-black text-ink">
                    {n.title}
                    {n.isNew && (
                      <span className="rounded bg-ink px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-lemon">New</span>
                    )}
                  </h3>
                  <p className="mt-1 text-sm text-ink/80">
                    From {n.senderName} · {formatPostTime(n.created_at)}
                  </p>
                  <p className="mt-3 whitespace-pre-line text-ink">{n.body}</p>
                  {/* Reactions (Dec 10): only staff see them */}
                  <NoticeReactions key={n.reaction ?? "none"} noticeId={n.id} title={n.title} reaction={n.reaction} readOnly={viewingAs !== null} />
                  <p className="mt-3 text-sm text-ink">
                    Questions? Email{" "}
                    <a href={`mailto:${PROGRAM_OFFICE_EMAIL}`} className={link}>
                      {PROGRAM_OFFICE_EMAIL}
                    </a>
                    .
                  </p>
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

const PROBLEMS: Record<string, string> = {
  paused: "You can't start new conversations while your posting is paused.",
  unavailable: "That conversation isn't available. They may have turned one-on-one messages off.",
  error: "Something went wrong, and the conversation didn't open. Please try again.",
};

/**
 * Students only (part 2): the on/off switch, their conversations, and the students they can
 * start one with (one-on-one messages on, no block either way). Full names (Dec 11).
 */
function OneOnOne({ home, problem, readOnly }: { home: DirectHome | null; problem: string | undefined; readOnly: boolean }) {
  return (
    <section aria-labelledby="one-on-one-heading" className="mt-10">
      <h2 id="one-on-one-heading" className="font-display text-2xl font-black text-ink">
        One-on-One Messages
      </h2>
      {problem && PROBLEMS[problem] && (
        <p role="alert" className="mt-2 font-bold text-cranberry">
          {PROBLEMS[problem]}
        </p>
      )}
      {home === null ? (
        <p role="alert" className="mt-2 font-bold text-ink">
          Your one-on-one messages couldn&rsquo;t load right now. Please refresh the page in a minute.
        </p>
      ) : (
        <>
          {readOnly ? (
            <p className="mt-2 text-ink">
              One-on-one messages are {home.on ? "on" : "off"} for this student. &ldquo;View as&rdquo; is read-only, so they
              can&rsquo;t be changed here.
            </p>
          ) : (
            <DirectMessagesSwitch on={home.on} />
          )}
          {home.conversations.length > 0 && (
            <ul aria-label="Your conversations" className="mt-4 grid gap-3">
              {home.conversations.map((c) => (
                <li key={c.id} className="flex items-start gap-3 rounded-lg border border-grey/40 bg-white p-4 text-ink">
                  {c.other && (
                    <span className="mt-1.5">
                      <PersonPicture person={c.other} size="md" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <Link href={`/messages/direct/${c.id}`} className={link + " inline-flex min-h-11 items-center text-lg"}>
                      {c.other?.name ?? "Someone no longer in the app"}
                    </Link>
                    {c.last && (
                      <>
                        <p className="mt-1 line-clamp-2 text-sm">
                          {c.last.mine && <span className="font-bold">You: </span>}
                          {c.last.body}
                        </p>
                        <p className="text-sm text-ink/80">
                          <time dateTime={c.last.createdAt}>{formatPostTime(c.last.createdAt)}</time>
                        </p>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {home.on && !readOnly && (
            <>
              <h3 className="mt-6 font-bold text-ink">Start a Conversation</h3>
              {home.canStart.length === 0 ? (
                <p className="mt-2 text-ink">
                  No other students have one-on-one messages on right now, or you&rsquo;re already talking with all of them.
                </p>
              ) : (
                <ul aria-label="Students you can message" className="mt-2 flex flex-wrap gap-2">
                  {home.canStart.map((g) => (
                    <li key={g.id}>
                      <form action={startConversation}>
                        <input type="hidden" name="otherId" value={g.id} />
                        <button
                          type="submit"
                          className={linkButton}
                        >
                          Message {g.name}
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

/** For every role: the official way to reach the Program Office (Nov 25) */
function ProgramOffice() {
  return (
    <section aria-labelledby="office-heading" className="mt-10 rounded-lg border border-grey/40 bg-cream p-5 text-ink">
      <h2 id="office-heading" className="font-display text-2xl font-black">
        Contact the Program Office
      </h2>
      <p className="mt-2">For questions, or anything you&rsquo;d like to keep private, email the Bright Path team.</p>
      <p className="mt-2">
        <a href={`mailto:${PROGRAM_OFFICE_EMAIL}`} className={link + " inline-flex min-h-11 items-center"}>
          Email {PROGRAM_OFFICE_EMAIL}
        </a>
      </p>
      <p className="mt-2 text-sm">
        If you&rsquo;re worried someone isn&rsquo;t safe, use the Report button on the message or post, or tell a staff
        member. In an emergency, call 911.
      </p>
    </section>
  );
}
