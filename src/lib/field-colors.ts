/**
 * One brand color per career field, the same everywhere in the app (color pass,
 * Nov 25): tags, project cards, progress bars and My Path; since color pass 3 also each
 * group's edges on My Groups, its page and its chat. Color is never the only signal: every
 * place that uses it also shows the field's name, or the name of the group it belongs to.
 *
 * Brand rules: the brand color at 100% only; saffron never next to black; lemon only
 * on black. These are used as dots, thin bands and bars, never behind small text. No deep red
 * (cranberry) in the layout: it's only for error messages (Dec 12).
 * Written out in full so Tailwind keeps every class.
 */
type FieldColor = {
  /** A small dot or square */
  dot: string;
  /** A thin colored border, for tags and chips */
  border: string;
  /** A thick colored top edge, for cards */
  top: string;
  /** A progress bar's fill */
  bar: string;
  /** A thick colored left edge, for the facilitator home's group cards (Dec 9) */
  left: string;
};

const COLORS: Record<string, FieldColor> = {
  healthcare: { dot: "bg-teal", border: "border-teal", top: "border-t-teal", bar: "bg-teal", left: "border-l-teal" },
  tech: { dot: "bg-brand", border: "border-brand", top: "border-t-brand", bar: "bg-brand", left: "border-l-brand" },
  // Orchid, not the deep red (Dec 12)
  business: { dot: "bg-orchid", border: "border-orchid", top: "border-t-orchid", bar: "bg-orchid", left: "border-l-orchid" },
  creative: { dot: "bg-saffron", border: "border-saffron", top: "border-t-saffron", bar: "bg-saffron", left: "border-l-saffron" },
};

const NEUTRAL: FieldColor = { dot: "bg-grey", border: "border-grey", top: "border-t-grey", bar: "bg-grey", left: "border-l-grey" };

/** The colors for a career field ("Not sure yet" and anything unknown are grey) */
export function fieldColor(field: string | null | undefined): FieldColor {
  return (field && COLORS[field]) || NEUTRAL;
}

/** Morning peer groups: teal everywhere (Dec 16) */
const PEER: FieldColor = { dot: "bg-teal", border: "border-teal", top: "border-t-teal", bar: "bg-teal", left: "border-l-teal" };

/**
 * A career group with no career field, like Leadership Circle (public speaking and teamwork): hot pink,
 * with a microphone and a "Leadership" tag (Dec 19). Hot pink is a tertiary color, so it's
 * only an edge, a dot or the icon circle, never behind text.
 */
const LEADERSHIP: FieldColor = { dot: "bg-hotpink", border: "border-hotpink", top: "border-t-hotpink", bar: "bg-hotpink", left: "border-l-hotpink" };

/**
 * A group's colors (Dec 19): a peer group teal; any other group its career field's color; a career
 * group with no field hot pink ("Leadership"); anything else grey. Color is never the only signal:
 * the group's name or tag always shows.
 */
export function groupColor(kind: string | null | undefined, field: string | null | undefined): FieldColor {
  if (kind === "peer") return PEER;
  if (field && COLORS[field]) return COLORS[field];
  if (kind === "career") return LEADERSHIP;
  return NEUTRAL;
}
