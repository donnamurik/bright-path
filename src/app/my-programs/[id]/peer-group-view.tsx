import Link from "next/link";
import { MessageSquare } from "lucide-react";
import type { PeerGroup } from "@/lib/peer-groups";
import { huddleDate } from "@/lib/huddles";
import type { Profile } from "@/lib/roles";
import { AvatarStack } from "@/app/home-cards";
import { HelpNote } from "@/app/help-note";
import { PageHeading } from "@/app/page-heading";
import { PersonCard } from "@/app/person-card";
import { mainButton } from "@/app/ui-styles";
import { CheckinList } from "@/app/peer-group/checkin-list";

/**
 * A morning peer group's page (Dec 16): opened from its card on My Groups, like a career
 * group. Its students, its group chat, and for its peer leader (and admins, read-only) the check-ins
 * for the next Saturday. No role notes (Dec 16: peer leaders are trained, the program director may add one).
 */
export function PeerGroupView({
  profile,
  group,
  leads,
  saturday,
  checked,
  readOnly,
}: {
  profile: Profile;
  group: PeerGroup;
  /** They're this group's peer leader */
  leads: boolean;
  saturday: { day: string; title: string | null } | null;
  /** Who's checked in for that Saturday; null if it couldn't load; undefined if not shown */
  checked?: Set<string> | null;
  readOnly: boolean;
}) {
  const students = group.students;
  const others = students.filter((g) => g.id !== group.leaderId);
  const showCheckins = leads || profile.role === "admin";
  return (
    <>
      <div className="rounded-lg border border-grey/40 border-t-[6px] border-t-teal bg-white p-5 text-ink">
        <PageHeading eyebrow="Peer Group" title={group.name} />
        {students.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <AvatarStack people={students.slice(0, 6)} size="sm" />
            <p className="text-sm font-bold">
              {students.length === 1 ? "1 student" : `${students.length} students`}
              {group.leader ? ` · Peer leader: ${group.leader.name}` : ""}
            </p>
          </div>
        )}
        <p className="mt-5">
          <Link href={`/messages/group/${group.id}`} className={mainButton}>
            <MessageSquare aria-hidden="true" className="size-5" />
            Open the Group Chat
          </Link>
        </p>
      </div>

      {showCheckins && (
        <section aria-labelledby="checkins-heading" className="mt-8">
          <h2 id="checkins-heading" className="font-display text-2xl font-black text-ink">
            {saturday ? (
              <>
                Check-Ins for <time dateTime={saturday.day}>{huddleDate(saturday.day)}</time>
              </>
            ) : (
              "Check-Ins"
            )}
          </h2>
          {checked === null ? (
            <p role="alert" className="mt-3 font-bold text-ink">
              The check-ins couldn&rsquo;t load right now. Please refresh the page in a minute.
            </p>
          ) : (
            <>
              <HelpNote className="mt-3">
                {!saturday
                  ? "No Saturday is planned right now. Check-ins will show here before the next one."
                  : leads
                    ? "Tick each student you've checked in with before Saturday. Staff see the count."
                    : "The peer leader ticks each student they've checked in with before Saturday."}
              </HelpNote>
              <CheckinList
                groupId={group.id}
                saturday={saturday?.day ?? null}
                students={others}
                checked={[...(checked ?? [])]}
                readOnly={readOnly || !leads}
              />
            </>
          )}
        </section>
      )}

      <section aria-labelledby="people-heading" className="mt-8">
        <h2 id="people-heading" className="font-display text-2xl font-black text-ink">
          In This Group
        </h2>
        {students.length === 0 ? (
          <p className="mt-3 text-ink">Nobody is in this group yet.</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {[...students]
              .sort((a, b) => Number(b.id === group.leaderId) - Number(a.id === group.leaderId))
              .map((g) => (
                <li key={g.id}>
                  <PersonCard person={g} detail={g.id === group.leaderId ? "This group's peer leader" : null} />
                </li>
              ))}
          </ul>
        )}
      </section>

    </>
  );
}
