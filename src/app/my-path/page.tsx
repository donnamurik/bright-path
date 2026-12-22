import type { Metadata } from "next";
import { Suspense } from "react";
import { getMyPath } from "@/lib/my-path";
import { portfolioProgress } from "@/lib/portfolio-progress";
import { fieldColor } from "@/lib/field-colors";
import { PortfolioCard } from "@/app/portfolio-card";
import { TIER_LABEL } from "@/lib/people-labels";
import { CAREER_FIELDS } from "@/lib/profile-fields";
import { requireRole } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { getMyBadges } from "@/lib/badges";
import { BadgeGrid } from "@/app/badge-grid";
import { DirectionForm, ItemForm, RoadmapForm, SharingForm, ShowBadgesForm, ValuesForm, WheelForm } from "./forms";
import {
  Contact,
  Check,
  Eye,
  FileText,
  Lightbulb,
  Map as MapIcon,
  Mic,
  Presentation,
  Star,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/** Each portfolio piece's icon on the timeline (Dec 10); anything new gets a star */
const PIECE_ICON: Record<string, LucideIcon> = {
  "about-me": FileText,
  "budget-basics": Wallet,
  "problem-and-idea": Lightbulb,
  "idea-notes": Lightbulb,
  "team-role": Users,
  "project-poster": Presentation,
  "showcase-piece": Trophy,
  resume: FileText,
  "intro-pitch": Mic,
  "budget-plan": Wallet,
  "self-advocacy": FileText,
  "problem-statement": MapIcon,
  workstream: Users,
  "mock-interview": Mic,
  "showcase-pitch": Trophy,
  linkedin: Contact,
};

export const metadata: Metadata = { title: "My Path · Bright Path" };

/**
 * My Path (decided Nov 24): private to each student. Their
 * direction (cluster choices; Discovering, Focusing or Going Deeper; the career wheel), their roadmap,
 * their values and mission, and My Portfolio, the pieces for their tier. Nobody else sees it in
 * the app. Private text isn't checked for unkind words, but safety signals alert staff, and the
 * page says so.
 */
export default function MyPathPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading
        eyebrow="Bright Path"
        dot="hotpink"
        title="My Path"
        description="Where you're headed, what you value, and your portfolio. Only you can see this page."
      />
      <Suspense fallback={<LoadingStatus />}>
        <MyPath />
      </Suspense>
    </main>
  );
}

const sectionHeading = "flex scroll-mt-24 items-center gap-3 font-display text-2xl font-black text-ink";

/**
 * My Path as a numbered journey (color pass 2): five steps, each with its own accent
 * color. A step they have started gets a thick ring in its color and "Started"; the others a
 * dashed grey ring. The numbers are always black on white, so they're easy to read.
 */
const STEPS = [
  { n: 1, id: "direction-heading", label: "Direction", ring: "border-brand" },
  { n: 2, id: "wheel-heading", label: "Explore", ring: "border-teal" },
  { n: 3, id: "roadmap-heading", label: "Roadmap", ring: "border-saffron" },
  { n: 4, id: "values-heading", label: "Values", ring: "border-hotpink" },
  { n: 5, id: "portfolio-heading", label: "Portfolio", ring: "border-orchid" },
] as const;

function StepNumber({ n }: { n: number }) {
  const ring = STEPS.find((s) => s.n === n)!.ring;
  return (
    <span aria-hidden="true" className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full border-4 ${ring} bg-white text-base`}>
      {n}
    </span>
  );
}

async function MyPath() {
  const { profile } = await requireRole("student");
  const [path, badges] = await Promise.all([getMyPath(profile).catch(() => null), getMyBadges(profile.id).catch(() => null)]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual"
  if (path === null) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        My Path couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  const fields = CAREER_FIELDS.filter((f) => f.value !== "not_sure").map((f) => ({ value: f.value, label: f.label }));
  // Their tier's checklist; both tiers' if an admin hasn't set their tier yet
  const { list: items, done, total } = portfolioProgress(profile.tier, path.items);
  // Their cluster choices as colored chips: the same color as everywhere in the app
  const choices = [
    { rank: "1st", value: path.firstChoice },
    { rank: "2nd", value: path.secondChoice },
  ].flatMap((c) => {
    const field = fields.find((f) => f.value === c.value);
    return field ? [{ rank: c.rank, value: field.value, label: field.label }] : [];
  });

  const started: Record<number, boolean> = {
    1: !!(path.firstChoice || path.secondChoice || path.stage),
    2: path.interests.length > 0,
    3: !!(path.roadmapNow || path.roadmapNear || path.roadmapLater),
    4: path.values.length > 0 || !!path.mission,
    5: done > 0,
  };

  return (
    <>
      <nav aria-label="Your steps" className="mt-6">
        <ol className="flex flex-wrap justify-between gap-2">
          {STEPS.map((s) => (
            <li key={s.n}>
              <a href={`#${s.id}`} className="flex min-h-11 min-w-14 flex-col items-center gap-1 text-xs font-bold text-ink">
                <span
                  aria-hidden="true"
                  className={
                    "inline-flex size-10 items-center justify-center rounded-full bg-white text-base " +
                    (started[s.n] ? `border-4 ${s.ring}` : "border-2 border-dashed border-grey")
                  }
                >
                  {s.n}
                </span>
                {s.label}
                <span className="sr-only">, step {s.n}, {started[s.n] ? "started" : "not started yet"}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <section aria-labelledby="sharing-heading" className="mt-6 rounded-lg border border-grey/40 bg-cream p-4 text-ink">
        <h2 id="sharing-heading" className="font-display text-xl font-black text-ink">
          Who Sees Your Path
        </h2>
        <p className="mt-1 text-sm">
          The Bright Path staff see your stage, career choices and interests, to match you with a mentor in your field. Everything
          else is just for you unless you choose to share it. If something you write suggests you might not be safe, a staff
          member will check in with you.
        </p>
        <SharingForm onProfile={path.sharing.onProfile} sharePath={path.sharing.sharePath} sharePortfolio={path.sharing.sharePortfolio} />
      </section>

      <section aria-labelledby="badges-heading" className="mt-10">
        <h2 id="badges-heading" className="scroll-mt-24 font-display text-2xl font-black text-ink">
          My Badges
        </h2>
        <p className="mt-2 text-ink">
          You earn each Saturday&rsquo;s skill badge by taking part in that session. It shows up here a few hours after
          the session. On the sign-up system you can see each badge, and add it to LinkedIn if you&rsquo;re 16 or older.
        </p>
        {badges === null ? (
          <p role="alert" className="mt-4 font-bold text-ink">
            Your badges couldn&rsquo;t load right now. Please refresh the page in a minute.
          </p>
        ) : badges.badges.length === 0 ? (
          <p className="mt-4 text-ink">This season&rsquo;s badges will show here soon.</p>
        ) : (
          <>
            <p className="mt-3 font-bold text-ink">
              {badges.badges.filter((b) => b.earned).length} earned so far this season
            </p>
            <BadgeGrid badges={badges.badges} label="Your skill badges this season" withLinks />
            <ShowBadgesForm show={badges.showOnProfile} />
          </>
        )}
      </section>

      <section aria-labelledby="direction-heading" className="mt-10">
        <h2 id="direction-heading" className={sectionHeading}>
          <StepNumber n={1} />
          My Direction
        </h2>
        <p className="mt-2 text-ink">Your first and second choice of cluster, and where you are right now.</p>
        <WhoSees text={path.sharing.onProfile ? "Staff see this to match you with the right mentor. It also shows on your profile." : "Staff see this to match you with the right mentor."} />
        {choices.length > 0 && (
          <ul aria-label="Your cluster choices" className="mt-3 flex flex-wrap gap-2">
            {choices.map((c) => (
              <li
                key={c.rank}
                className={`inline-flex items-center gap-2 rounded border-2 ${fieldColor(c.value).border} px-3 py-1 text-sm font-bold text-ink`}
              >
                <span aria-hidden="true" className={`size-2.5 rounded-full ${fieldColor(c.value).dot}`} />
                {c.rank}: {c.label}
              </li>
            ))}
          </ul>
        )}
        <DirectionForm fields={fields} first={path.firstChoice} second={path.secondChoice} stage={path.stage} />
      </section>

      <section aria-labelledby="wheel-heading" className="mt-10">
        <h2 id="wheel-heading" className={sectionHeading}>
          <StepNumber n={2} />
          Explore All Careers
        </h2>
        <p className="mt-2 text-ink">
          The Career Wheel shows careers in every field, beyond Bright Path&rsquo;s own career clusters. Open a group and pick anything that sparks even a little curiosity. It&rsquo;s not a decision, just a start.
        </p>
        <WhoSees text={path.sharing.onProfile ? "Staff see this too, and it shows on your profile." : "Staff see this too, to match you with the right mentor."} />
        <WheelForm chosen={path.interests} />
      </section>

      <section aria-labelledby="roadmap-heading" className="mt-10">
        <h2 id="roadmap-heading" className={sectionHeading}>
          <StepNumber n={3} />
          My Roadmap
        </h2>
        <WhoSees text={path.sharing.sharePath ? "You’re sharing this with the Bright Path staff and your mentor." : "Only you see this."} />
        <RoadmapForm now={path.roadmapNow} near={path.roadmapNear} later={path.roadmapLater} />
      </section>

      <section aria-labelledby="values-heading" className="mt-10">
        <h2 id="values-heading" className={sectionHeading}>
          <StepNumber n={4} />
          My Values and Mission
        </h2>
        {/* Their mission, once written, as a large quote (the brand's quote style: bold italic) */}
        {path.mission && (
          <blockquote className="mt-4 border-l-4 border-brand pl-4 font-display text-xl font-bold italic text-ink">
            &ldquo;{path.mission}&rdquo;
          </blockquote>
        )}
        <WhoSees text={path.sharing.sharePath ? "You’re sharing this with the Bright Path staff and your mentor." : "Only you see this."} />
        <ValuesForm values={path.values} mission={path.mission} />
      </section>

      <section aria-labelledby="portfolio-heading" className="mt-10">
        <h2 id="portfolio-heading" className={sectionHeading}>
          <StepNumber n={5} />
          My Portfolio
        </h2>
        <p className="mt-2 text-ink">
          {profile.tier ? `${TIER_LABEL[profile.tier]}: ` : ""}Your pieces for the year. Tick each one when it&rsquo;s done.
        </p>
        <WhoSees text={path.sharing.sharePortfolio ? "You’re sharing this with the Bright Path staff and your mentor." : "Only you see this."} />
        <PortfolioCard done={done} total={total} title="Progress" level={3} className="mt-4" />
        {/* Portfolio option C (Dec 14): two columns of cards, each piece with its own icon in a
            colored square (the brand colors in turn); a piece they have done gets a red square and a check */}
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {items.map((i, n) => {
            const isDone = path.items.get(i.key)?.done ?? false;
            const Icon = PIECE_ICON[i.key] ?? Star;
            return (
              <li key={i.key} className={"rounded-lg border bg-white p-4 " + (isDone ? "border-brand" : "border-grey/40")}>
                <span
                  aria-hidden="true"
                  className={
                    "relative mb-3 flex size-12 items-center justify-center rounded-lg " +
                    (isDone ? "bg-brand text-white" : PIECE_SQUARE[n % PIECE_SQUARE.length])
                  }
                >
                  <Icon className="size-6" />
                  {isDone && (
                    <span className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full border-2 border-white bg-ink">
                      <Check className="size-3.5 text-white" strokeWidth={3} />
                    </span>
                  )}
                </span>
                <ItemForm
                  itemKey={i.key}
                  label={i.label}
                  when={i.when}
                  done={isDone}
                  note={path.items.get(i.key)?.note ?? ""}
                />
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

/** Who sees this part of their path, in plain words above it */
function WhoSees({ text }: { text: string }) {
  return (
    <p className="mt-2 inline-flex items-center gap-2 rounded bg-cream px-3 py-1 text-base font-bold text-ink">
      <Eye aria-hidden="true" className="size-4" />
      {text}
    </p>
  );
}

/** Each piece's icon square, in the brand colors in turn (portfolio option C, Dec 14). Black icon on saffron. */
const PIECE_SQUARE = ["bg-teal text-white", "bg-saffron text-ink", "bg-orchid text-white", "bg-magenta text-white"] as const;
