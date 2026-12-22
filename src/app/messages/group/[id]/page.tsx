import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { getPeerGroupPage } from "@/lib/peer-groups";
import { getGroupPage } from "@/lib/groups";
import { AvatarStack } from "@/app/home-cards";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveRefresh } from "@/app/live-refresh";
import { liveTopic } from "@/lib/live";
import { getChat, hiddenAuthors } from "@/lib/chat";
import { markConversationOpened } from "@/lib/message-alerts";
import { groupColor } from "@/lib/field-colors";
import { getCurrentProfile, mentorCleared, requireAnyRole } from "@/lib/roles";
import { postingState } from "@/lib/standing";
import { isUuid } from "@/lib/text";
import { throwIfTimedOut } from "@/lib/time-limits";
import { BlockNotice } from "@/app/block-notice";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { PausedNotice } from "@/app/standing-notice";
import { TrainingNotice } from "@/app/training-notice";
import { ChatForm } from "../../chat-controls";
import { ChatThread } from "../../chat-thread";

export const metadata: Metadata = { title: "Group Chat · Messages · Bright Path" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ done?: string }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * One Bright Path group's chat: its students, facilitators and cleared mentors,
 * and admins. The latest messages, oldest at the top, and a message box at the bottom.
 */
export default function GroupChatPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Chat params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Chat({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "instructor", "mentor", "admin"]);
  const { id } = await params;
  const { done } = await searchParams;
  if (!isUuid(id)) notFound();
  if (!mentorCleared(profile)) return <TrainingNotice />;

  const [chat, standing, me, page] = await Promise.all([
    getChat(profile, id).catch(() => undefined),
    postingState(profile),
    getCurrentProfile(),
    // Who's in the group, for the header's pictures (Dec 14); left out if it can't load
    getGroupPage(profile, id, { readOnly: true }).catch(() => null),
  ]);
  // A morning peer group (Dec 16) has no group page: its students and peer leader for the header
  const peer = page ? null : await getPeerGroupPage(profile, id).catch(() => null);
  // Its peer leader in the header, like a group's adults, unless they're in a block with this student
  const hidden = peer?.leader ? await hiddenAuthors(profile).catch(() => null) : null;
  const leader = peer?.leader && hidden !== null && !hidden.has(peer.leader.id) ? peer.leader : null;
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not an empty chat
  if (chat === null) notFound();
  if (chat === undefined) {
    return (
      <p role="alert" className="font-bold text-ink">
        This chat couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  const readOnly = !!me?.viewingAs; // "View as" is read-only
  // They opened it: their next new-message alert for this chat can be sent. Not for "View as"
  if (!readOnly) await markConversationOpened(profile.id, { classId: id });

  return (
    <>
      <p>
        <Link href="/messages" className={link + " inline-flex min-h-11 items-center text-sm"}>
          Back to Messages
        </Link>
      </p>
      {/* Group chat option C (Dec 14): a header band in the group's color with its name, who's
          in it and the staff note (the same color as its group page, color pass 3) */}
      <div
        className={`mt-2 rounded-lg border border-grey/40 border-t-[6px] p-5 text-ink ${peer ? "border-t-teal bg-cream" : `${groupColor(chat.kind, chat.field).top} ${BAND[chat.field ?? ""] ?? "bg-cream"}`}`}
      >
        <PageHeading eyebrow="Group Chat" dot="magenta" title={chat.name} />
        {peer && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {leader && <AvatarStack people={[leader]} size="sm" />}
            <p className="font-bold">{peerLine(peer, leader)}</p>
          </div>
        )}
        {page && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {/* The adults' pictures only: a student in a block with their isn't shown anywhere in the chat (code review) */}
            <AvatarStack people={[...page.facilitators, ...page.mentors].slice(0, 6)} size="sm" />
            <p className="font-bold">{membersLine(page)}</p>
          </div>
        )}
        <p className="mt-3 flex items-start gap-2">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink" />
          <span>
            <b>Staff can read this chat.</b>{" "}
            {peer
              ? "Everyone in this group can read it, and so can Bright Path staff."
              : "Everyone in this group, its facilitators and mentors can read it, and so can Bright Path staff."}{" "}
            Every message is checked to keep everyone safe.
          </span>
        </p>
      </div>
      <BlockNotice done={done} />

      <ChatThread
        messages={chat.messages}
        profile={profile}
        readOnly={readOnly}
        back={`/messages/group/${id}`}
        canReact={!readOnly && standing === "ok"}
      />
      {/* Live updates: new messages and reactions appear without a refresh */}
      <LiveRefresh topic={liveTopic({ group: id })} times={chat.messages.filter((m) => m.authorId !== profile.id).map((m) => m.createdAt)} />

      <p className="mt-4">
        <Link href={`/messages/group/${id}`} className={link + " inline-flex min-h-11 items-center text-sm"}>
          Check for new messages
        </Link>
      </p>

      {readOnly ? (
        <p className="mt-6 text-sm text-ink">&ldquo;View as&rdquo; is read-only, so you can&rsquo;t send messages here.</p>
      ) : standing === "paused" ? (
        <PausedNotice profile={profile} />
      ) : (
        <ChatForm place={{ groupId: id }} label={chat.name} />
      )}
    </>
  );
}

/** The header band's light tint for each career field (Dec 14). No red tint: the brand's red is used at 100% only. */
const BAND: Record<string, string> = {
  healthcare: "bg-teal/10",
  business: "bg-orchid/10",
  creative: "bg-saffron/15",
  tech: "bg-cream",
};

/** "Maya Facilitator, Casey Mentor and 4 students" */
function membersLine(page: { facilitators: { name: string }[]; mentors: { name: string }[]; students: unknown[] }): string {
  const adults = [...page.facilitators, ...page.mentors].map((p) => p.name);
  const students = page.students.length;
  const studentsText = students === 0 ? "" : `${students} ${students === 1 ? "student" : "students"}`;
  if (adults.length === 0) return studentsText;
  if (!studentsText) return adults.join(", ");
  return `${adults.join(", ")} and ${studentsText}`;
}

/** "Ana Demo (Peer Leader) and 10 students", or just "11 students" when their name isn't shown */
function peerLine(peer: { students: { id: string }[] }, leader: { id: string; name: string } | null): string {
  const others = leader ? peer.students.filter((g) => g.id !== leader.id).length : peer.students.length;
  const studentsText = `${others} ${others === 1 ? "student" : "students"}`;
  return leader ? `${leader.name} (Peer Leader) and ${studentsText}` : studentsText;
}
