import { Briefcase, HeartPulse, Laptop, Mic, Palette, type LucideIcon } from "lucide-react";

/**
 * The round icon beside each group card's tag (Dec 18, option C), on My Groups and the
 * admin Career Groups page: the career field's icon for a career group, two people for a peer
 * group, a lightbulb for a project team (the same as Projects in the menu). Decorative: the tag
 * says what it is. White on its color, never black on saffron.
 */
export function GroupIcon({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span aria-hidden="true" className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full ${color}`}>
      <Icon className="size-5 text-white" />
    </span>
  );
}

/** Each career field's icon (Dec 18); a microphone for a career group with no field, like Leadership
 *  Circle, whose focus is public speaking (Dec 19) */
const FIELD_ICON: Record<string, LucideIcon> = {
  tech: Laptop,
  healthcare: HeartPulse,
  business: Briefcase,
  creative: Palette,
};

export function fieldIcon(field: string | null | undefined): LucideIcon {
  return (field && FIELD_ICON[field]) || Mic;
}

/** The small outlined tag for a career group with no field (Dec 19), like the field tags */
export function LeadershipTag() {
  return (
    <span className="inline-flex items-center gap-2 rounded border-2 border-hotpink px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink">
      <span aria-hidden="true" className="size-2.5 rounded-full bg-hotpink" />
      Leadership
    </span>
  );
}
