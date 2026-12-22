import Link from "next/link";
import { Pencil } from "lucide-react";
import type { Role } from "@/lib/roles";
import { fieldColor } from "@/lib/field-colors";
import { careerFieldLabel } from "@/lib/profile-fields";
import { PersonPicture } from "@/app/person-picture";

/**
 * The top of a profile (color pass 2): one black card, the page's one bold block.
 * Their picture large, with a ring in their first career field's color; their name and pronouns; a
 * small lemon label (lemon only on black); and white chips with black text for their grade and
 * career field. The field's dot is extra: its name always shows.
 * The ring has a thin white gap on both sides, so it never touches the black card or a staff
 * member's black initials circle (brand rule: saffron never next to black).
 * On their own profile, a student's picture has a red pen in its corner that opens their avatar
 * builder (editAvatarHref, Nov 28).
 */
export function ProfileHeader({
  person,
  name,
  label,
  pronouns,
  chips = [],
  field,
  editAvatarHref,
}: {
  person: { first_name: string; last_name: string; nickname?: string | null; role: Role; avatar?: unknown };
  name: string;
  /** "My Profile", or the person's role */
  label: string;
  pronouns?: string | null;
  /** Small facts, such as "11th–12th Grade" */
  chips?: string[];
  /** Their first career field (a value like "tech"), for the ring and a chip */
  field?: string | null;
  /** Their own profile only: where the pen on their picture goes (the avatar builder) */
  editAvatarHref?: string;
}) {
  const color = fieldColor(field);
  return (
    <section aria-labelledby="profile-name" className="rounded-lg bg-ink p-5 text-white">
      <div className="flex flex-wrap items-center gap-5">
        <span className="relative inline-flex">
          <span className={`inline-flex rounded-full border-4 ${field ? color.border : "border-white"} bg-white p-1 ring-2 ring-white`}>
            <PersonPicture person={person} size="lg" />
          </span>
          {editAvatarHref && (
            // White on the brand color, with a white ring so it stands out on the black card
            <Link
              href={editAvatarHref}
              aria-label="Edit my avatar"
              title="Edit my avatar"
              className="absolute -bottom-1 -right-1 flex size-11 items-center justify-center rounded-full bg-brand text-xl font-bold text-white ring-2 ring-white hover:bg-ink"
            >
              <Pencil aria-hidden="true" className="size-5" />
            </Link>
          )}
        </span>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-lemon">{label}</p>
          <h1 id="profile-name" className="mt-1 font-display text-4xl font-black">
            {name}
          </h1>
          {pronouns && <p className="mt-1">{pronouns}</p>}
          {(chips.length > 0 || field) && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="About">
              {chips.map((c) => (
                <li key={c} className="rounded bg-white px-2 py-1 text-xs font-bold uppercase tracking-[0.14em] text-ink">
                  {c}
                </li>
              ))}
              {field && (
                <li className="inline-flex items-center gap-1.5 rounded bg-white px-2 py-1 text-xs font-bold text-ink">
                  <span aria-hidden="true" className={`size-2.5 rounded-full ${color.dot}`} />
                  {careerFieldLabel(field)}
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
