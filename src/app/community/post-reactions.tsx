import { Hand, Heart, Star } from "lucide-react";
import type { CommunityPost } from "@/lib/community";
import { REACTIONS } from "@/lib/community-rules";
import { toggleReaction } from "./comment-actions";

/**
 * Reactions. Each person sees which reactions they gave. Only the poster sees how
 * many their post got: nobody else sees a count to compare (Settled Plan, Nov 10).
 * Plain forms, so they work without JavaScript. Also on a project's Notes and Discussion tab
 *, for the group's posts shown there.
 */
export function PostReactions({ post }: { post: CommunityPost }) {
  const counts = post.reactionCounts;
  const total = counts ? REACTIONS.reduce((n, r) => n + counts[r.kind], 0) : 0;
  // A suspended student, or a parent whose reaction setting changed (Nov 28), sees only
  // the reactions they already gave, so they can take them back
  const buttons = post.canReact
    ? REACTIONS
    : (post.paused || post.viewerRole === "parent") && post.status === "visible"
      ? REACTIONS.filter((r) => post.myReactions.includes(r.kind))
      : [];
  if (buttons.length === 0 && !counts) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {buttons.length > 0 &&
        buttons.map((r) => {
          const given = post.myReactions.includes(r.kind);
          return (
            <form key={r.kind} action={toggleReaction.bind(null, post.id, r.kind)}>
              <button
                type="submit"
                aria-pressed={given}
                className={
                  `inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-sm font-bold text-ink ${REACTION_STYLE[r.kind].border} ` +
                  (given ? "bg-cream" : "bg-white hover:bg-cream")
                }
              >
                <ReactionIcon kind={r.kind} given={given} />
                {/* The button's name is the word ("Heart"); "pressed" tells screen readers it's theirs */}
                {r.label}
                {given && <span aria-hidden="true"> · You</span>}
              </button>
            </form>
          );
        })}
      {counts && (
        <p className="text-sm text-ink">
          {total === 0
            ? "No reactions yet. Only you can see this."
            : "Your post got " +
              REACTIONS.filter((r) => counts[r.kind] > 0)
                .map((r) => `${counts[r.kind]} ${r.label.toLowerCase()}${counts[r.kind] === 1 ? "" : "s"}`)
                .join(", ") +
              ". Only you can see this."}
        </p>
      )}
    </div>
  );
}

/**
 * Each reaction's look (color pass 2): a rounded button with a colored outline, an
 * icon and its word (no emoji in the designed screens, brand rule). Theirs is filled cream, its
 * icon filled in, and marked "You". Clap's black icon is never filled saffron (brand rule:
 * saffron never next to black); the cream button and "You" show it's theirs.
 */
const REACTION_STYLE = {
  heart: { border: "border-brand", icon: "text-brand", fill: "fill-brand" },
  clap: { border: "border-saffron", icon: "text-ink", fill: "" },
  star: { border: "border-teal", icon: "text-ink", fill: "fill-teal" },
} as const;

function ReactionIcon({ kind, given }: { kind: keyof typeof REACTION_STYLE; given: boolean }) {
  const style = REACTION_STYLE[kind];
  const Icon = kind === "heart" ? Heart : kind === "clap" ? Hand : Star;
  return <Icon aria-hidden="true" className={`size-4 ${style.icon} ${given ? style.fill : ""}`} />;
}
