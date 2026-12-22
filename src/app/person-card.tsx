import Link from "next/link";
import { ROLE_LABEL, type MentorKind, type Role } from "@/lib/roles";
import { personTag } from "@/lib/people-labels";
import { displayName } from "@/lib/profile-fields";
import { PersonPicture } from "./person-picture";

/**
 * A small card for a person: picture, name (linking to their profile), role and
 * pronouns, plus an optional line such as interests. Adults always show their role, so a
 * student can tell at a glance who's an adult (Settled Plan, Nov 10).
 */
export function PersonCard({
  person,
  detail,
}: {
  person: {
    id: string;
    first_name: string;
    last_name: string;
    role: Role;
    avatar?: unknown;
    nickname?: string | null;
    pronouns?: string | null;
    /** Mentors: shown as "Industry Mentor" or "College Mentor" (Nov 24) */
    mentor_kind?: MentorKind | null;
    /** Students: shown as "Peer Leader" */
    is_peer_leader?: boolean | null;
  };
  detail?: string | null;
}) {
  return (
    <div className="flex items-start gap-4 rounded-lg border border-grey/40 bg-white p-4">
      <PersonPicture person={person} size="md" />
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink">
          {personTag(person) ?? ROLE_LABEL[person.role]}
        </p>
        <Link
          href={`/people/${person.id}`}
          className="font-bold text-ink underline decoration-brand decoration-2 underline-offset-4"
        >
          {displayName(person)}
        </Link>
        {person.pronouns && <span className="ml-2 text-sm text-ink/80">({person.pronouns})</span>}
        {detail && <p className="mt-1 text-sm text-ink">{detail}</p>}
      </div>
    </div>
  );
}
