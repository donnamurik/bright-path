import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveRefresh } from "@/app/live-refresh";
import { liveTopic } from "@/lib/live";
import { getDirectChat } from "@/lib/direct";
import { getCurrentProfile, requireAnyRole } from "@/lib/roles";
import { postingState } from "@/lib/standing";
import { isUuid } from "@/lib/text";
import { markConversationOpened } from "@/lib/message-alerts";
import { throwIfTimedOut } from "@/lib/time-limits";
import { BlockNotice } from "@/app/block-notice";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { PausedNotice } from "@/app/standing-notice";
import { ChatForm } from "../../chat-controls";
import { ChatThread } from "../../chat-thread";

export const metadata: Metadata = { title: "One-on-One · Messages · Bright Path" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ done?: string }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * A one-on-one conversation between two students (part 2). Only its two students open it,
 * and admins, reading it for safety (from Review). New messages only while both students have
 * one-on-one messages on; a block closes it for both.
 */
export default function DirectChatPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Direct params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Direct({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "admin"]);
  const { id } = await params;
  const { done } = await searchParams;
  if (!isUuid(id)) notFound();

  const [chat, standing, me] = await Promise.all([
    getDirectChat(profile, id).catch(() => undefined),
    postingState(profile),
    getCurrentProfile(),
  ]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not an empty conversation
  // After a block the conversation is closed: say so instead of "not found"
  if (chat === null && done === "blocked") {
    return (
      <>
        <BlockNotice done={done} />
        <p className="mt-6">
          <Link href="/messages" className={link + " inline-flex min-h-11 items-center"}>
            Back to Messages
          </Link>
        </p>
      </>
    );
  }
  if (chat === null) notFound();
  if (chat === undefined) {
    return (
      <p role="alert" className="font-bold text-ink">
        This conversation couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  const readOnly = !!me?.viewingAs || profile.role === "admin"; // admins read for safety; "View as" is read-only
  // They opened it: their next new-message alert for this conversation can be sent
  if (!readOnly) await markConversationOpened(profile.id, { conversationId: id });
  const name = chat.other?.name ?? "someone no longer in the app";

  return (
    <>
      <p>
        <Link href="/messages" className={link + " inline-flex min-h-11 items-center text-sm"}>
          Back to Messages
        </Link>
      </p>
      <PageHeading eyebrow="One-on-One" dot="hotpink" title={chat.title} />
      <p className="mt-4 rounded-lg border border-grey/40 bg-cream p-4 text-sm text-ink">
        Only the two of you and Bright Path staff can read this conversation. Every message is checked to keep everyone
        safe.
      </p>
      <BlockNotice done={done} />

      <ChatThread
        messages={chat.messages}
        profile={profile}
        readOnly={!!me?.viewingAs}
        back={`/messages/direct/${id}`}
        canReact={!readOnly && chat.open && standing === "ok"}
      />
      {/* Live updates: new messages and reactions appear without a refresh */}
      <LiveRefresh topic={liveTopic({ direct: id })} times={chat.messages.filter((m) => m.authorId !== profile.id).map((m) => m.createdAt)} />

      <p className="mt-4">
        <Link href={`/messages/direct/${id}`} className={link + " inline-flex min-h-11 items-center text-sm"}>
          Check for new messages
        </Link>
      </p>

      {readOnly ? (
        <p className="mt-6 text-sm text-ink">
          {me?.viewingAs ? "“View as” is read-only, so you can’t send messages here." : "Staff can read this conversation but not send messages in it."}
        </p>
      ) : !chat.open ? (
        <p className="mt-6 text-ink">
          This conversation is closed for now: one of you has turned one-on-one messages off. Earlier messages stay here.
        </p>
      ) : standing === "paused" ? (
        <PausedNotice profile={profile} />
      ) : (
        <ChatForm place={{ conversationId: id }} label={name} />
      )}
    </>
  );
}
