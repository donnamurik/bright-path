"use client";

import { useMemo } from "react";
import { ChevronDown, RotateCcw, Shuffle } from "lucide-react";
import {
  AVATAR_CREDIT,
  BACKGROUNDS,
  CLOTHES,
  COVERINGS,
  DEFAULT_AVATAR,
  EYEBROWS,
  EYES,
  FABRIC_COLORS,
  GLASSES,
  HAIR_AND_HEAD,
  HAIR_COLORS,
  MOUTHS,
  randomAvatar,
  SKIN_TONES,
  type AvatarChoices,
  type Choice,
  type ColorChoice,
} from "@/lib/avatar-options";
import { avatarDataUri } from "@/lib/avatar-svg";

/**
 * The avatar builder. Every choice is a real radio button, so it works with
 * the keyboard (arrow keys) and screen readers. Picture choices show a small preview of
 * their avatar with that option; color choices show a swatch with the color's name.
 * The sections fold away so the page isn't overwhelming on a phone.
 */
export function AvatarBuilder({
  value,
  onChange,
  disabled = false,
}: {
  value: AvatarChoices;
  onChange: (next: AvatarChoices) => void;
  disabled?: boolean;
}) {
  const set = (key: keyof AvatarChoices) => (v: string) => onChange({ ...value, [key]: v });
  const preview = (key: keyof AvatarChoices) => (v: string) => avatarDataUri({ ...value, [key]: v }, 96);
  const covering = COVERINGS.has(value.top);
  const big = useMemo(() => avatarDataUri(value, 256), [value]);

  return (
    <div className="grid gap-6 md:grid-cols-[12rem_1fr]">
      <div className="flex flex-col items-center gap-3 md:sticky md:top-24 md:self-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={big} alt="Preview of your avatar" className="size-40 rounded-full border border-grey/40" />
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(randomAvatar())}
            className="inline-flex min-h-11 items-center gap-2 rounded border border-grey/60 px-3 font-bold text-ink hover:bg-cream disabled:opacity-50"
          >
            <Shuffle aria-hidden="true" className="size-5 text-brand" />
            Surprise me
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(DEFAULT_AVATAR)}
            className="inline-flex min-h-11 items-center gap-2 rounded border border-grey/60 px-3 font-bold text-ink hover:bg-cream disabled:opacity-50"
          >
            <RotateCcw aria-hidden="true" className="size-5 text-ink/70" />
            Start over
          </button>
        </div>
        <p className="text-center text-xs text-ink/80">{AVATAR_CREDIT}</p>
      </div>

      <fieldset disabled={disabled} className="grid min-w-0 gap-3">
        <legend className="sr-only">Build your avatar</legend>

        <Section title="Hair and Head Coverings" open>
          <PictureChoices legend="Style" name="top" options={HAIR_AND_HEAD} value={value.top} onPick={set("top")} preview={preview("top")} />
          {covering ? (
            <ColorChoices legend="Covering color" name="hatColor" options={FABRIC_COLORS} value={value.hatColor} onPick={set("hatColor")} />
          ) : (
            <ColorChoices legend="Hair color" name="hairColor" options={HAIR_COLORS} value={value.hairColor} onPick={set("hairColor")} />
          )}
        </Section>

        <Section title="Skin Tone">
          <ColorChoices legend="Skin tone" name="skin" options={SKIN_TONES} value={value.skin} onPick={set("skin")} />
        </Section>

        <Section title="Face">
          <PictureChoices legend="Eyes" name="eyes" options={EYES} value={value.eyes} onPick={set("eyes")} preview={preview("eyes")} />
          <PictureChoices legend="Eyebrows" name="eyebrows" options={EYEBROWS} value={value.eyebrows} onPick={set("eyebrows")} preview={preview("eyebrows")} />
          <PictureChoices legend="Mouth" name="mouth" options={MOUTHS} value={value.mouth} onPick={set("mouth")} preview={preview("mouth")} />
          <PictureChoices legend="Glasses" name="glasses" options={GLASSES} value={value.glasses} onPick={set("glasses")} preview={preview("glasses")} />
        </Section>

        <Section title="Clothes">
          <PictureChoices legend="Clothes" name="clothes" options={CLOTHES} value={value.clothes} onPick={set("clothes")} preview={preview("clothes")} />
          <ColorChoices legend="Clothes color" name="clothesColor" options={FABRIC_COLORS} value={value.clothesColor} onPick={set("clothesColor")} />
        </Section>

        <Section title="Background">
          <ColorChoices legend="Background color" name="background" options={BACKGROUNDS} value={value.background} onPick={set("background")} />
        </Section>
      </fieldset>
    </div>
  );
}

function Section({ title, open = false, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group rounded-lg border border-grey/40 bg-white">
      {/* The arrow shows it opens, and turns when it's open */}
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 font-bold text-ink [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown aria-hidden="true" className="size-5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-5 border-t border-grey/30 p-4">{children}</div>
    </details>
  );
}

const optionBox =
  "relative flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 p-1 text-center text-sm text-ink " +
  "has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal";

function PictureChoices({
  legend,
  name,
  options,
  value,
  onPick,
  preview,
}: {
  legend: string;
  name: string;
  options: Choice[];
  value: string;
  onPick: (v: string) => void;
  preview: (v: string) => string;
}) {
  return (
    <fieldset>
      <legend className="font-bold text-ink">{legend}</legend>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <label key={o.value} className={optionBox + (selected ? " border-brand bg-cream" : " border-grey/40 hover:bg-cream")}>
              <input type="radio" name={`avatar-${name}`} value={o.value} checked={selected} onChange={() => onPick(o.value)} className="sr-only" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview(o.value)} alt="" className="size-16 rounded-full" loading="lazy" />
              <span className={selected ? "font-bold" : undefined}>{o.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ColorChoices({
  legend,
  name,
  options,
  value,
  onPick,
}: {
  legend: string;
  name: string;
  options: ColorChoice[];
  value: string;
  onPick: (v: string) => void;
}) {
  return (
    <fieldset>
      <legend className="font-bold text-ink">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <label
              key={o.value}
              title={o.label}
              className={
                "flex size-12 cursor-pointer items-center justify-center rounded-full border-2 " +
                "has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal " +
                (selected ? "border-ink" : "border-transparent")
              }
            >
              <input type="radio" name={`avatar-${name}`} value={o.value} checked={selected} onChange={() => onPick(o.value)} className="sr-only" />
              <span aria-hidden="true" className="size-9 rounded-full border border-grey/60" style={{ backgroundColor: `#${o.value}` }} />
              <span className="sr-only">{o.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
