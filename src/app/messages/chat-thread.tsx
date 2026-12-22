import type { ChatMessage } from "@/lib/chat";
import { formatPostTime } from "@/lib/community";
import { formatDay, formatTime, localDay } from "@/lib/local-time";
import { canBlock, canReport } from "@/lib/community-rules";
import { personTag } from "@/lib/people-labels";
import { ROLE_LABEL, type Profile } from "@/lib/roles";
import { PersonPicture } from "@/app/person-picture";
import { ReportButton } from "@/app/community/moderation-controls";
import { RemoveMessageButton } from "./chat-controls";
import { ChatReactions } from "./chat-reactions";

/**
 * The messages of a group chat or a one-on-one conversation, oldest at the
 * top. Everyone can report a message (not their own); a student reporting another student can also
 * block them; admins can remove a message. "View as" is read-only. Nobody's contact details are
 * ever shown.
 * Design (Dec 10, option 5B): one thread, grouped by day, each message with its avatar;
 * their own rows are tinted cream with a red edge, adults have a small role tag, and "You" always
 * says whose it is.
 *  - back: this page, to come back to after a report with a block
 *  - canReact: they may react to messages: the same people who may send one here now
 */
export function ChatThread({
  messages,
  profile,
  readOnly,
  back,
  canReact,
}: {
  messages: ChatMessage[];
  profile: Profile;
  readOnly: boolean;
  back: string;
  canReact: boolean;
}) {
  // Grouped by day (Eastern time), oldest first
  const days: { day: string; label: string; messages: ChatMessage[] }[] = [];
  const thisYear = localDay(new Date()).slice(0, 4);
  for (const m of messages) {
    const day = localDay(m.createdAt);
    const last = days[days.length - 1];
    if (last && last.day === day) last.messages.push(m);
    // The year too when it isn't this year, so last December and this one never look the same
    else days.push({ day, label: formatDay(m.createdAt) + (day.slice(0, 4) === thisYear ? "" : `, ${day.slice(0, 4)}`), messages: [m] });
  }
  return (
    <>
      <h2 className="sr-only">Messages</h2>
      {messages.length === 0 ? (
        <p className="mt-6 text-ink">No messages yet. Say hello!</p>
      ) : (
        <div className="mt-6 overflow-hidden rounded-lg border border-grey/40 bg-white">
          {days.map((d) => (
            <section key={d.day} aria-label={d.label}>
              <h3 className="border-b border-grey/30 bg-cream px-4 py-1.5 text-center text-sm font-bold text-ink">{d.label}</h3>
              <ol>
                {d.messages.map((m) => {
                  const mine = m.authorId === profile.id;
                  const who = m.author?.name ?? "Someone no longer in the app";
                  const label = `${who}, ${formatPostTime(m.createdAt)}`;
                  return (
                    <li
                      key={m.id}
                      id={`message-${m.id}`}
                      className={
                        "flex gap-3 border-b border-grey/30 px-4 py-3 text-ink last:border-b-0 " +
                        (mine ? "border-l-4 border-l-brand bg-cream" : "border-l-4 border-l-transparent")
                      }
                    >
                      <span className="shrink-0">{m.author && <PersonPicture person={m.author} size="sm" />}</span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 text-sm">
                          <span className="font-bold">{mine ? "You" : who}</span>
                          {/* Adults always show their role; a peer leader shows their tag */}
                          {m.author && (m.author.role !== "student" || personTag(m.author)) && (
                            <span className="inline-block rounded border border-ink px-1.5 text-xs font-bold uppercase tracking-[0.14em]">
                              {personTag(m.author) ?? ROLE_LABEL[m.author.role]}
                            </span>
                          )}
                          <span className="text-ink/80">
                            <time dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>
                          </span>
                        </p>
                        <p className="mt-1 whitespace-pre-line">{m.body}</p>
                        <ChatReactions
                          messageId={m.id}
                          about={mine ? `your message, ${formatPostTime(m.createdAt)}` : label}
                          reactions={m.reactions}
                          canReact={canReact && !readOnly}
                          canTakeBack={!readOnly}
                          isAuthor={mine}
                        />
                        {!readOnly && (
                          <div className="flex flex-wrap items-center gap-x-4">
                            {m.authorId && m.author && canReport(profile.id, m.authorId) && (
                              <ReportButton
                                kind="message"
                                id={m.id}
                                offerBlock={canBlock(profile.role, m.author.role)}
                                back={back}
                              />
                            )}
                            {profile.role === "admin" && <RemoveMessageButton messageId={m.id} label={label} />}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
