import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink, type LucideIcon } from "lucide-react";
import type { ScheduleItem } from "@/lib/schedule";
import type { Role } from "@/lib/roles";
import { formatTime } from "@/lib/local-time";
import { careerFieldLabel } from "@/lib/profile-fields";
import { afterLongBreak } from "@/lib/student-home";
import { DateTile } from "@/app/date-tile";
import { PersonPicture } from "@/app/person-picture";

/*
 * The pieces every home page shares (uniform home pages):
 * the student home's layout for every role.
 *  - HomeGreeting: a small label with a red dot, then "Hi, [name]!" with the name in red
 *  - NextSessionCard: white with a red top edge, a date tile, time and place
 *  - BlackCard: the role's highlight (lemon heading; links white with a lemon underline)
 *  - WhatsNewCard: a teal-edged card of rows, each with a black icon in a cream square, an
 *    optional picture of what's new (avatars, a progress bar, a badge, a tag) and one action
 */

export const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";
/** Small links on a black card (design exception): white with a lemon underline */
export const darkLink = "font-bold text-white underline decoration-lemon decoration-2 underline-offset-4";
const eyebrow = "text-xs font-bold uppercase tracking-[0.14em] text-ink";

export function HomeGreeting({ label, hi = "Hi", name }: { label?: string | null; hi?: string; name: string }) {
  return (
    <div>
      {label && (
        <p className={`flex items-center gap-2 ${eyebrow}`}>
          <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
          {label}
        </p>
      )}
      <h1 className="mt-2 font-display text-4xl font-black text-ink md:text-5xl">
        {hi}, <span className="text-brand">{name}</span>!
      </h1>
    </div>
  );
}

/**
 * The next session. undefined: it couldn't load; null: none planned. heading: for parents,
 * "Ava's Next Session". scheduleLink: false for parents, who have no Schedule page. extra: a
 * line under the place, such as the sign-up system RSVP link for parents.
 */
export function NextSessionCard({
  next,
  heading,
  scheduleLink = true,
  extra,
}: {
  next: ScheduleItem | null | undefined;
  heading?: string;
  scheduleLink?: boolean;
  extra?: ReactNode;
}) {
  // A long gap (like December): say so warmly (Nov 30 design)
  const longBreak = next ? afterLongBreak(next.startsAt) : false;
  return (
    <section aria-labelledby="next-heading" className="rounded-lg border border-grey/40 border-t-[6px] border-t-brand bg-white p-5">
      <h2 id="next-heading" className="font-display text-lg font-black text-ink">
        {heading ?? (longBreak ? "Next Bright Path" : "Next Session")}
      </h2>
      {next === undefined ? (
        <p role="alert" className="mt-3 font-bold text-ink">
          The next session couldn&rsquo;t load right now. Please refresh the page in a minute.
        </p>
      ) : next === null ? (
        <p className="mt-3 text-ink">No sessions are planned right now. Check back soon.</p>
      ) : (
        <div className="mt-3 flex gap-5">
          <DateTile iso={next.startsAt} />
          <div className="grid min-w-0 gap-2">
            <div>
              <p className="font-display text-2xl font-black text-ink">{next.day?.theme || next.groupName}</p>
              {/* The session's own name under the skill area (Dec 15) */}
              {next.day?.sessionName && <p className="text-lg font-bold text-ink">{next.day.sessionName}</p>}
            </div>
            {longBreak && <p className="text-ink">Enjoy the break. We&rsquo;ll see you then!</p>}
            <p className="text-ink">
              {formatTime(next.startsAt)} to {formatTime(next.endsAt)}
              {next.location && (
                <>
                  <br />
                  {next.location}
                </>
              )}
            </p>
            {(next.day?.spotlight || next.day?.skill) && (
              <ul className="flex flex-wrap gap-2 text-sm">
                {next.day?.spotlight && (
                  <li className="rounded border border-grey/40 bg-cream px-2.5 py-1 text-ink">Spotlight: {careerFieldLabel(next.day.spotlight)}</li>
                )}
                {next.day?.skill && <li className="rounded border border-grey/40 bg-cream px-2.5 py-1 text-ink">Badge: {next.day.skill}</li>}
              </ul>
            )}
            {extra}
            {scheduleLink && (
              <p>
                <Link href="/schedule" className={link + " inline-flex min-h-11 items-center"}>
                  See the full schedule
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** The black highlight card beside the next session */
export function BlackCard({ id, title, children, footer }: { id: string; title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-lg bg-ink p-5 text-white">
      <h2 id={id} className="font-display text-lg font-black text-lemon">
        {title}
      </h2>
      {children}
      {footer && <div className="mt-auto">{footer}</div>}
    </section>
  );
}

/**
 * The white card beside the next session on staff homes (option A "bigger and
 * roomier": in place of the black card). A colored top edge, a big heading, the content in the
 * middle, and the season bar at the bottom, so it fills its space beside the card next to it.
 */
export function SideCard({
  id,
  title,
  edge,
  intro,
  children,
  season,
}: {
  id: string;
  title: string;
  /** The top edge's color class, like "border-t-orchid" */
  edge: string;
  intro?: ReactNode;
  children: ReactNode;
  season?: { done: number; total: number } | null;
}) {
  return (
    <section aria-labelledby={id} className={`flex h-full flex-col justify-between gap-5 rounded-lg border border-grey/40 border-t-[6px] ${edge} bg-white p-6 text-ink`}>
      <div>
        <h2 id={id} className="font-display text-2xl font-black md:text-3xl">
          {title}
        </h2>
        {intro}
      </div>
      {children}
      {season && <SeasonBar done={season.done} total={season.total} />}
    </section>
  );
}

/** This season's Saturdays: "Saturday 4 of 7" with a big red number, and a bar of seven parts */
export function SeasonBar({ done, total }: { done: number; total: number }) {
  const current = Math.min(done + 1, total);
  const finished = done >= total;
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-bold">This season</span>
        <span className="text-lg font-bold">
          {finished ? (
            <>All {total} Saturdays done</>
          ) : (
            <>
              Saturday <span className="font-display text-4xl font-black leading-none text-brand">{current}</span> of {total}
            </>
          )}
        </span>
      </p>
      <span aria-hidden="true" className="mt-2 flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-3 flex-1 rounded-full ${i < done ? "bg-brand" : "bg-grey/30"}`} />
        ))}
      </span>
    </div>
  );
}

/** A small tag, like the Spotlight and Badge tags: optional colored dot, bold words */
export function Tag({ dot, children }: { dot?: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded border border-grey/40 bg-cream px-3 py-1 font-bold text-ink">
      {dot && <span aria-hidden="true" className={`size-3 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

/** One row of a What's New card */
export type HomeItem = {
  key: string;
  icon: LucideIcon;
  text: ReactNode;
  href: string;
  action: string;
  /** What the action opens, for screen readers ("Open: your group chat") */
  srAction: string;
  /** A small picture of what's new, on the right: avatars, a progress bar, a badge, a tag */
  visual?: ReactNode;
  /** Opens another site in a new tab */
  external?: boolean;
};

/**
 * Each kind of row's icon color (Dec 9: like the admin tiles, option A3), on the cream square.
 * Brand palette only: no saffron or grey (too faint as thin lines), no lemon on white. The words
 * carry the meaning; the color is decoration. No deep red (only for error messages, Dec 12).
 */
const ROW_COLOR: Record<string, string> = {
  chat: "text-teal",
  project: "text-brand",
  post: "text-orchid",
  profile: "text-magenta",
  path: "text-orchid",
  parents: "text-magenta",
  children: "text-magenta",
  apply: "text-magenta",
  badge: "text-teal",
  news: "text-brand",
};

export function HomeRows({ items }: { items: HomeItem[] }) {
  return (
    <ul className="mt-3">
      {items.map((i) => (
        <li key={i.key} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-grey/30 py-2 last:border-b-0">
          <span className="flex min-w-0 flex-1 basis-64 items-center gap-3 text-ink">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-grey/40 bg-cream">
              <i.icon className={`size-5 ${ROW_COLOR[i.key] ?? "text-ink"}`} />
            </span>
            <span className="min-w-0">{i.text}</span>
          </span>
          <span className="flex shrink-0 items-center gap-4">
            {i.visual}
            {i.external ? (
              <a href={i.href} target="_blank" rel="noopener noreferrer" className={link + " inline-flex min-h-11 items-center gap-1"}>
                {i.action}
                <ExternalLink aria-hidden="true" className="size-4" />
                <span className="sr-only">: {i.srAction} (opens in a new tab)</span>
              </a>
            ) : (
              <Link href={i.href} className={link + " inline-flex min-h-11 items-center"}>
                {i.action}
                <span className="sr-only">: {i.srAction}</span>
              </Link>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The What's New card: a heading, one line under it, an optional red button (white on red needs
 * text-xl font-bold), then the rows. aside: something beside the button, like avatars.
 */
export function WhatsNewCard({
  id,
  title,
  subtitle,
  button,
  aside,
  items,
  children,
}: {
  id: string;
  title: string;
  subtitle?: ReactNode;
  button?: { href: string; label: string };
  aside?: ReactNode;
  items: HomeItem[];
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="rounded-lg border border-grey/40 border-t-[6px] border-t-teal bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id={id} className="font-display text-2xl font-black text-ink">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-ink">{subtitle}</p>}
        </div>
        {(button || aside) && (
          <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto">
            {aside}
            {button && (
              <Link
                href={button.href}
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded bg-brand px-4 py-2 text-xl font-bold text-white hover:bg-ink"
              >
                {button.label}
              </Link>
            )}
          </div>
        )}
      </div>
      {items.length > 0 && <HomeRows items={items} />}
      {children}
    </section>
  );
}

/** A teal progress bar with its words beside it ("2 of 4 steps"); the words carry the meaning */
export function ProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total > 0 ? Math.round((100 * done) / total) : 0;
  return (
    <span className="flex items-center gap-2 text-sm whitespace-nowrap text-ink">
      <span aria-hidden="true" className="block h-2.5 w-24 overflow-hidden rounded-full bg-grey/30">
        <span className="block h-full bg-teal" style={{ width: `${pct}%` }} />
      </span>
      {label}
    </span>
  );
}

/** A few people's pictures, overlapping (decorative: the row's words name what's new) */
export function AvatarStack({
  people,
  size = "sm",
}: {
  people: { id: string; first_name: string; last_name: string; nickname?: string | null; role: Role; avatar?: unknown }[];
  size?: "sm" | "md";
}) {
  if (people.length === 0) return null;
  return (
    <span aria-hidden="true" className="flex">
      {people.map((p, i) => (
        <span key={p.id} className={"rounded-full border-2 border-white" + (i > 0 ? " -ml-2" : "")}>
          <PersonPicture person={p} size={size} />
        </span>
      ))}
    </span>
  );
}
