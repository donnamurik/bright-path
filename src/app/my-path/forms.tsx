"use client";

import { mainButton } from "@/app/ui-styles";
import { HelpLinkText } from "@/app/help-link-text";
import { useActionState, useRef, useState } from "react";
import { Compass, Hammer, Heart, Palette, Sprout, Users, Wallet, X, type LucideIcon } from "lucide-react";
import { CAREER_WHEEL, MISSION_LIMIT, NOTE_LIMIT, ROADMAP_LIMIT, STAGES, VALUES, VALUES_MAX } from "@/lib/my-path-data";
import { saveDirection, saveInterests, saveItem, saveRoadmap, saveSharing, saveShowBadges, saveValues, type PathFormState } from "./actions";

const input =
  "mt-1 block w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";
const button = mainButton;

const fresh: PathFormState = { error: null, message: null, savedAt: 0 };

function Result({ state }: { state: PathFormState }) {
  if (state.error) {
    return (
      <p role="alert" className="font-bold text-cranberry">
        <HelpLinkText text={state.error} />
      </p>
    );
  }
  if (state.message) {
    return (
      <p role="status" className="font-bold text-ink">
        <HelpLinkText text={state.message} />
      </p>
    );
  }
  return null;
}

function Save({ pending, label = "Save" }: { pending: boolean; label?: string }) {
  return (
    <button type="submit" disabled={pending} className={button}>
      {pending ? "Saving…" : label}
    </button>
  );
}

/** My Direction: first and second cluster choice, and their stage (Discovering, Focusing or Going Deeper) */
export function DirectionForm({
  fields,
  first,
  second,
  stage,
}: {
  fields: { value: string; label: string }[];
  first: string | null;
  second: string | null;
  stage: string | null;
}) {
  const [state, action, pending] = useActionState(saveDirection, fresh);
  // After a refused save, their picks stay (React resets a form after each save)
  const v = state.values;
  const firstValue = v?.first ?? first ?? "";
  const secondValue = v?.second ?? second ?? "";
  const stageValue = v?.stage ?? stage ?? "";
  return (
    <form action={action} className="mt-4 grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="font-bold text-ink">
          First choice
          <select name="first" defaultValue={firstValue} className={input + " min-h-11"}>
            <option value="">Not chosen yet</option>
            {fields.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label className="font-bold text-ink">
          Second choice
          <select name="second" defaultValue={secondValue} className={input + " min-h-11"}>
            <option value="">Not chosen yet</option>
            {fields.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="grid gap-2">
        <legend className="font-bold text-ink">Where are you right now?</legend>
        {STAGES.map((s) => (
          <label key={s.value} className="flex min-h-11 items-center gap-3 text-ink">
            <input type="radio" name="stage" value={s.value} defaultChecked={stageValue === s.value} className="size-5" />
            <span className="font-bold">{s.label}:</span> {s.description}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <Save pending={pending} />
        <Result state={state} />
      </div>
    </form>
  );
}

/** The career wheel, as a list: they tick the areas that interest them */
export function WheelForm({ chosen }: { chosen: string[] }) {
  const [state, action, pending] = useActionState(saveInterests, fresh);
  const saved = state.values?.areas !== undefined ? state.values.areas.split("|").filter(Boolean) : chosen;
  // Explore All Careers option C (Dec 14): their picks at the top, the groups as colored
  // tiles, and the open group's careers below as checkbox chips. The picks are kept here and sent
  // as hidden fields, so a closed group's picks are saved too. (Picking needs JavaScript, like the
  // rest of the app's forms; the code review noted the old list also worked without it.)
  const [picked, setPicked] = useState(() => new Set(saved));
  const [seen, setSeen] = useState(state.savedAt);
  if (state.savedAt !== seen) {
    setSeen(state.savedAt);
    setPicked(new Set(saved));
  }
  const [open, setOpen] = useState<number | null>(null);
  const toggle = (area: string, on: boolean) =>
    setPicked((p) => {
      const next = new Set(p);
      if (on) next.add(area);
      else next.delete(area);
      return next;
    });
  const all = CAREER_WHEEL.flatMap((g) => g.clusters.flatMap((c) => c.areas));
  const mine = all.filter((a) => picked.has(a));
  // Not saved yet: their picks differ from what was last saved (code review: don't let "Saved." mislead)
  const savedSet = new Set(saved);
  const unsaved = mine.length !== savedSet.size || mine.some((a) => !savedSet.has(a));
  const picksRef = useRef<HTMLElement>(null);
  // Removing a pick keeps the keyboard focus nearby: the next pick's X, the one before, or the heading
  const removePick = (area: string) => {
    const i = mine.indexOf(area);
    const after = mine[i + 1] ?? mine[i - 1] ?? null;
    toggle(area, false);
    requestAnimationFrame(() => {
      const box = picksRef.current;
      const target = after ? box?.querySelector<HTMLElement>(`[data-remove="${CSS.escape(after)}"]`) : box?.querySelector<HTMLElement>("h3");
      target?.focus();
    });
  };

  return (
    <form action={action} className="mt-4 grid gap-5">
      {mine.map((a) => (
        <input key={a} type="hidden" name="area" value={a} />
      ))}

      <section ref={picksRef} aria-labelledby="picks-heading" className="rounded-lg border border-grey/40 bg-white p-4">
        <h3 id="picks-heading" tabIndex={-1} className="font-display text-lg font-black text-ink">
          Your Picks ({mine.length})
        </h3>
        {mine.length === 0 ? (
          <p className="mt-1 text-ink">Nothing yet. Open a group below and pick anything that sparks your curiosity.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {mine.map((a) => (
              <li key={a} className="inline-flex min-h-11 items-center gap-1 rounded border-2 border-brand bg-cream pl-3 text-ink">
                <span className="font-bold">{a}</span>
                <button
                  type="button"
                  onClick={() => removePick(a)}
                  data-remove={a}
                  aria-label={`Remove ${a}`}
                  className="inline-flex size-11 items-center justify-center rounded hover:bg-white"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CAREER_WHEEL.map((g, i) => {
          const look = WHEEL_LOOK[i % WHEEL_LOOK.length];
          const Icon = WHEEL_ICON[g.grouping] ?? Compass;
          const total = g.clusters.reduce((n, c) => n + c.areas.length, 0);
          const count = g.clusters.reduce((n, c) => n + c.areas.filter((a) => picked.has(a)).length, 0);
          const isOpen = open === i;
          return (
            <li key={g.grouping}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls="wheel-open-group"
                onClick={() => setOpen(isOpen ? null : i)}
                className={
                  "flex h-full min-h-11 w-full flex-col items-start gap-2 rounded-lg border border-t-[6px] p-4 text-left text-ink " +
                  look.top +
                  (isOpen ? ` border-2 ${look.edge} ${look.tint}` : " border-grey/40 bg-white hover:bg-cream")
                }
              >
                <span aria-hidden="true" className={`flex size-10 items-center justify-center rounded-full ${look.circle}`}>
                  <Icon className="size-5" />
                </span>
                <span className="font-display text-lg font-black">{g.grouping}</span>
                {/* Once they pick some, the count stands out (Dec 19): a red outline, black text */}
                <span className={count > 0 ? "rounded border-2 border-brand px-2 py-0.5 font-bold" : "font-bold"}>
                  {count} of {total} picked
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {open !== null && (
        <section id="wheel-open-group" aria-label={CAREER_WHEEL[open].grouping} className="grid gap-3">
          {CAREER_WHEEL[open].clusters.map((c) => (
            <fieldset key={c.name} className={`rounded-lg p-4 ${WHEEL_LOOK[open % WHEEL_LOOK.length].tint}`}>
              <legend className="sr-only">{c.name}</legend>
              <p aria-hidden="true" className="font-display text-lg font-black text-ink">
                {c.name}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {c.areas.map((a) => {
                  const on = picked.has(a);
                  return (
                    <label
                      key={a}
                      className={
                        "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded border-2 bg-white px-3 text-ink " +
                        (on ? "border-brand font-bold" : "border-grey/50")
                      }
                    >
                      <input type="checkbox" checked={on} onChange={(e) => toggle(a, e.target.checked)} className="size-5 accent-brand" />
                      {a}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <Save pending={pending} label="Save What Interests Me" />
        {unsaved ? (
          <p role="status" className="font-bold text-ink">
            You have unsaved picks.
          </p>
        ) : (
          <Result state={state} />
        )}
      </div>
    </form>
  );
}

/**
 * Each Career Wheel group's look (Dec 19, all the brand color): a red top edge and a red icon
 * circle with a white icon; each group's own icon tells them apart, so the page isn't busy. Open:
 * a red border on cream (never a light red: the brand's red is used at 100% only).
 */
const WHEEL_LOOK = [{ top: "border-t-brand", edge: "border-brand", circle: "bg-brand text-white", tint: "bg-cream" }] as const;

const WHEEL_ICON: Record<string, LucideIcon> = {
  "Creating and Experiencing": Palette,
  "Investing in the Future": Wallet,
  "Caring for Communities": Heart,
  "Cultivating Resources": Sprout,
  "Building and Moving": Hammer,
  "Connecting and Supporting Success (in every field)": Users,
};

/** My Roadmap: now, near future, longer term */
export function RoadmapForm({ now, near, later }: { now: string; near: string; later: string }) {
  const [state, action, pending] = useActionState(saveRoadmap, fresh);
  const v = state.values;
  // A timeline (color pass 2): a colored line with a dot for each point, teal for
  // now, saffron for the near future and red for the longer term. The words carry the meaning.
  const box = (name: string, label: string, hint: string, value: string, line: string, dot: string) => (
    <div className={`relative border-l-4 pb-2 pl-6 ${line}`}>
      <span aria-hidden="true" className={`absolute -left-[11px] top-0 size-[18px] rounded-full border-2 border-white ${dot}`} />
      <label className="font-bold text-ink">
        {label}
        <span className="block font-normal">{hint}</span>
        <textarea name={name} rows={3} maxLength={ROADMAP_LIMIT} defaultValue={v?.[name] ?? value} className={input} />
      </label>
    </div>
  );
  return (
    <form action={action} className="mt-4 grid gap-2">
      {box("now", "Now", "Something you can do this month: a club, a class, a question to ask your mentor.", now, "border-teal", "bg-teal")}
      {box("near", "Near future", "This year or next: shadowing, volunteering, a summer program.", near, "border-saffron", "bg-saffron")}
      {box("later", "Longer term", "Where you'd like to be after high school.", later, "border-transparent", "bg-brand")}
      <div className="flex flex-wrap items-center gap-4">
        <Save pending={pending} label="Save My Roadmap" />
        <Result state={state} />
      </div>
    </form>
  );
}

/** Values and Mission: their top 3 values and a mission statement */
export function ValuesForm({ values, mission }: { values: string[]; mission: string }) {
  const [state, action, pending] = useActionState(saveValues, fresh);
  const chosen = new Set(state.values?.chosen !== undefined ? state.values.chosen.split("|").filter(Boolean) : values);
  return (
    <form action={action} className="mt-4 grid gap-4">
      <fieldset>
        <legend className="font-bold text-ink">My top {VALUES_MAX} values</legend>
        {/* Chips: a pink outline, filled pink once chosen (black text on hot pink passes contrast) */}
        <div className="mt-2 flex flex-wrap gap-2">
          {VALUES.map((v) => (
            <label
              key={v}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded border-2 border-hotpink bg-white px-3 font-bold text-ink has-[:checked]:bg-hotpink"
            >
              <input type="checkbox" name="value" value={v} defaultChecked={chosen.has(v)} className="size-4 accent-ink" />
              {v}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="font-bold text-ink">
        My mission statement
        <span className="block font-normal">
          3 to 5 sentences: what you want your work to do, how, and the difference you want to make.
        </span>
        <textarea name="mission" rows={5} maxLength={MISSION_LIMIT} defaultValue={state.values?.mission ?? mission} className={input} />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <Save pending={pending} label="Save My Values and Mission" />
        <Result state={state} />
      </div>
    </form>
  );
}

/** One portfolio item: done, and an optional private note */
export function ItemForm({ itemKey, label, when, done, note }: { itemKey: string; label: string; when: string; done: boolean; note: string }) {
  const [state, action, pending] = useActionState(saveItem, fresh);
  return (
    <form action={action} aria-label={label} className="grid gap-2 rounded-lg border border-grey/40 bg-white p-4">
      <input type="hidden" name="key" value={itemKey} />
      <label className="flex min-h-11 items-center gap-3 text-ink">
        <input type="checkbox" name="done" defaultChecked={state.values ? state.values.done === "on" : done} className="size-5 accent-teal" />
        <span className="font-bold">{label}</span>
      </label>
      <p className="text-sm text-ink">{when}</p>
      <label className="text-sm font-bold text-ink">
        Note (optional)
        <input name="note" maxLength={NOTE_LIMIT} defaultValue={state.values?.note ?? note} className={input + " min-h-11"} />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} aria-label={`Save: ${label}`} className={button}>
          {pending ? "Saving…" : "Save"}
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Badges: show them on their profile too, or only here. Off unless they turn it on. */
export function ShowBadgesForm({ show }: { show: boolean }) {
  const [state, action, pending] = useActionState(saveShowBadges, fresh);
  const checked = state.values ? state.values.show === "on" : show;
  return (
    <form action={action} className="mt-6 grid gap-3 rounded-lg border border-grey/40 bg-white p-4">
      <div className="flex items-start gap-3">
        <input
          id="show-badges"
          type="checkbox"
          name="show"
          defaultChecked={checked}
          aria-describedby="show-badges-hint"
          className="mt-1 size-5 shrink-0 accent-brand"
        />
        <div>
          <label htmlFor="show-badges" className="font-bold text-ink">
            Show my badges on my profile
          </label>
          <p id="show-badges-hint" className="mt-1 text-sm text-ink">
            People in your groups, your mentor and your family can see your profile. If this is off, only you and the Bright
            Path staff can see your badges.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Save pending={pending} />
        <Result state={state} />
      </div>
    </form>
  );
}

/**
 * Who Sees Your Path: three switches, all off at first. Says plainly
 * who sees what (NN/g teen guideline #106).
 */
export function SharingForm({ onProfile, sharePath, sharePortfolio }: { onProfile: boolean; sharePath: boolean; sharePortfolio: boolean }) {
  const [state, action, pending] = useActionState(saveSharing, fresh);
  const v = state.values;
  const switches = [
    {
      name: "onProfile",
      checked: v ? v.onProfile === "on" : onProfile,
      label: "Show my stage, career choices and interests on my profile",
      hint: "People in your groups, your mentor and your family can see your profile. The Bright Path staff always see these, to match you with a mentor in your field.",
    },
    {
      name: "sharePath",
      checked: v ? v.sharePath === "on" : sharePath,
      label: "Share my roadmap, values and mission with the Bright Path staff and my mentor",
      hint: "Never with parents. If this is off, only you see them.",
    },
    {
      name: "sharePortfolio",
      checked: v ? v.sharePortfolio === "on" : sharePortfolio,
      label: "Share my portfolio with the Bright Path staff and my mentor",
      hint: "Never with parents. If this is off, only you see it.",
    },
  ];
  return (
    <form action={action} className="mt-4 grid gap-4 rounded-lg border border-grey/40 bg-white p-4">
      {switches.map((sw) => (
        <div key={sw.name} className="flex items-start gap-3">
          <input
            id={`share-${sw.name}`}
            type="checkbox"
            name={sw.name}
            defaultChecked={sw.checked}
            aria-describedby={`share-${sw.name}-hint`}
            className="mt-1 size-5 shrink-0 accent-brand"
          />
          <div>
            <label htmlFor={`share-${sw.name}`} className="font-bold text-ink">
              {sw.label}
            </label>
            <p id={`share-${sw.name}-hint`} className="mt-1 text-sm text-ink">
              {sw.hint}
            </p>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-4">
        <Save pending={pending} />
        <Result state={state} />
      </div>
    </form>
  );
}
