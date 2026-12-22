import Link from "next/link";
import { SESSION_KINDS } from "@/lib/group-limits";
import { formatDay, formatTime } from "@/lib/local-time";
import type { ScheduleItem } from "@/lib/schedule";
import { hasDetails, type ProgramDay } from "@/lib/program-day-limits";
import { careerFieldLabel } from "@/lib/profile-fields";
import { DateTile } from "@/app/date-tile";
import { fieldColor } from "@/lib/field-colors";

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Each kind of day has its color (color pass): a thick top edge and a small tag.
 * Project work and workshops have outlined tags: small black text on red doesn't pass contrast,
 * and black never sits on saffron (brand rule). The tag's word carries the meaning.
 */
const KIND_STYLE = {
  project: { top: "border-t-brand", tag: "border-2 border-brand bg-white" },
  workshop: { top: "border-t-saffron", tag: "border-2 border-saffron bg-white" },
  visit: { top: "border-t-teal", tag: "border-2 border-teal bg-teal" },
} as const;

/**
 * One Bright Path session, the same on the Schedule and in "Coming Up" on every home
 * page: when (Eastern time), what kind of day (each kind has its color), where, the
 * group and its facilitators, that Saturday's theme, skill and spotlight field, and
 * the "This week" note.
 *  - groupLink: link the group's name to its page (not for parents, who can't open it)
 *  - calendar: show "Add to calendar" (upcoming sessions on the Schedule)
 */
export function SessionCard({
  session: s,
  groupLink = true,
  calendar = false,
  next = false,
  upNext = false,
}: {
  session: ScheduleItem;
  groupLink?: boolean;
  calendar?: boolean;
  /**
   * The very next session on a student's home page: a black card with "Next Up" and
   * the date in electric lemon (lemon only on black; no saffron on black, so the kind tag is
   * outlined in lemon)
   */
  next?: boolean;
  /**
   * The next session on the Schedule (Nov 30 design): a thicker outline and a black "Next"
   * tag (white on black, so it passes contrast at a small size)
   */
  upNext?: boolean;
}) {
  const kind = SESSION_KINDS.find((k) => k.kind === s.kind)!.label;
  const style = KIND_STYLE[s.kind];
  const when = formatDay(s.startsAt);
  if (next) {
    return (
      <article aria-label={`Next up, ${when}: ${s.groupName}, ${kind}`} className="rounded-lg bg-ink p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-lemon">Next Up</p>
        <p className="mt-1 font-display text-2xl font-black text-lemon">
          <time dateTime={s.startsAt}>{when}</time>
        </p>
        <p className="mt-1">
          {formatTime(s.startsAt)} to {formatTime(s.endsAt)}
          {s.location && <> · {s.location}</>}
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="rounded border-2 border-lemon px-2 py-0.5 text-xs font-bold text-lemon">{kind}</span>
          {groupLink ? (
            <Link
              href={`/my-programs/${s.groupId}`}
              className="inline-flex min-h-11 items-center font-bold text-white underline decoration-lemon decoration-2 underline-offset-4"
            >
              {s.groupName}
            </Link>
          ) : (
            s.groupName
          )}
          {s.facilitators.length > 0 && <span>with {s.facilitators.map((f) => f.name).join(", ")}</span>}
        </p>
        <DayDetails day={s.day} />
        {s.notes && <p className="mt-2 whitespace-pre-line">This week: {s.notes}</p>}
      </article>
    );
  }
  return (
    <article
      aria-label={`${upNext ? "Next: " : ""}${when}: ${s.groupName}, ${kind}`}
      className={`flex gap-4 rounded-lg border-t-[6px] bg-white p-4 text-ink ${style.top} ${upNext ? "border-2 border-ink" : "border border-grey/40"}`}
    >
      {/* The date tile: cream, bold black words, a big red number. Hidden from screen
          readers here, since the line beside it already says the date (from the code review) */}
      <div aria-hidden="true">
        <DateTile iso={s.startsAt} size="sm" />
      </div>
      <div className="min-w-0 flex-1">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {upNext && <span className="rounded bg-ink px-2 py-0.5 text-xs font-bold text-white">Next</span>}
        <span className={`rounded px-2 py-0.5 text-xs font-bold text-ink ${style.tag}`}>{kind}</span>
        <span className="font-bold">
          <time dateTime={s.startsAt}>{when}</time>, {formatTime(s.startsAt)} to {formatTime(s.endsAt)}
        </span>
      </p>
      {s.location && <p className="mt-1 text-sm">{s.location}</p>}
      <p className="mt-1 text-sm">
        {groupLink ? (
          <Link href={`/my-programs/${s.groupId}`} className={link}>
            {s.groupName}
          </Link>
        ) : (
          s.groupName
        )}
        {s.facilitators.length > 0 && <> · with {s.facilitators.map((f) => f.name).join(", ")}</>}
      </p>
      <DayDetails day={s.day} />
      {s.notes && <p className="mt-2 whitespace-pre-line">This week: {s.notes}</p>}
      {calendar && (
        <p className="mt-2">
          <a
            href={`/schedule/calendar?session=${s.id}`}
            aria-label={`Add to calendar: ${s.groupName}, ${when}`}
            className={link + " inline-flex min-h-11 items-center text-sm"}
          >
            Add to calendar
          </a>
        </p>
      )}
      </div>
    </article>
  );
}

/**
 * That Saturday's theme (with its session name under it, Dec 15), skill of the day, spotlight field and "good to know" note,
 * the same for every group. Works on the white card and the black Next Up card (it inherits the
 * text color). The field's dot is extra: its name always shows.
 */
function DayDetails({ day }: { day: ProgramDay | null }) {
  if (!hasDetails(day)) return null;
  return (
    <div className="mt-2 text-sm">
      {day.theme && <p className="font-display text-lg font-black">{day.theme}</p>}
      {day.sessionName && <p className="text-base font-bold">{day.sessionName}</p>}
      {(day.skill || day.spotlight) && (
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          {day.skill && (
            <span>
              <span className="font-bold">Skill of the day:</span> {day.skill}
            </span>
          )}
          {day.spotlight && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-2.5 rounded-full ${fieldColor(day.spotlight).dot}`} />
              <span className="font-bold">Spotlight:</span> {careerFieldLabel(day.spotlight)}
            </span>
          )}
        </p>
      )}
      {day.challenge && (
        <p className="mt-1">
          <span className="font-bold">Capstone Challenge:</span> {day.challenge}
        </p>
      )}
      {day.goodToKnow && (
        <p className="mt-1 whitespace-pre-line">
          <span className="font-bold">Good to know:</span> {day.goodToKnow}
        </p>
      )}
    </div>
  );
}
