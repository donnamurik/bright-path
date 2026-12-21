import { UserRound } from "lucide-react";
import { readAvatar } from "@/lib/avatar-options";
import { avatarDataUri } from "@/lib/avatar-svg";
import { initials, usesAvatar } from "@/lib/profile-fields";
import type { Role } from "@/lib/roles";

const SIZES = { sm: "size-8 text-xs", md: "size-12 text-base", lg: "size-24 text-3xl" } as const;
const PIXELS = { sm: 32, md: 48, lg: 96 } as const;

/**
 * A person's picture everywhere they appear:
 *  - students: their avatar (LinkedIn headshots replace it later)
 *  - mentors, facilitators and admins: a circle with their initials (headshots later)
 *  - parents, and students who haven't built an avatar yet: a plain person icon
 * The picture is decorative (alt=""), because the person's name is always shown next to it.
 */
export function PersonPicture({
  person,
  size = "md",
}: {
  person: { first_name: string; last_name: string; nickname?: string | null; role: Role; avatar?: unknown };
  size?: keyof typeof SIZES;
}) {
  const shape = "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full " + SIZES[size];

  if (usesAvatar(person.role)) {
    const choices = readAvatar(person.avatar);
    if (choices) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarDataUri(choices, PIXELS[size] * 2)} alt="" className={shape} />
      );
    }
  }

  if (person.role === "parent" || usesAvatar(person.role)) {
    return (
      <span aria-hidden="true" className={shape + " bg-cream text-ink/70"}>
        <UserRound className="size-3/5" />
      </span>
    );
  }

  return (
    <span aria-hidden="true" className={shape + " bg-ink font-display font-black text-white"}>
      {initials(person)}
    </span>
  );
}
