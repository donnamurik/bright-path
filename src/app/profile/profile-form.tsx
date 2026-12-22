"use client";

import { HelpNote } from "@/app/help-note";
import { useActionState, useEffect, useState } from "react";
import { Briefcase, Heart, Link2, PenLine, UserRound, type LucideIcon } from "lucide-react";
import { CAREER_FIELDS, LIMITS, PRONOUN_SUGGESTIONS } from "@/lib/profile-fields";
import { fieldColor } from "@/lib/field-colors";
import { saveProfile, type ProfileState } from "./actions";
import { HelpLinkText } from "@/app/help-link-text";

export type ProfileValues = {
  nickname: string;
  pronouns: string;
  bio: string;
  interests: string;
  askMeAbout: string;
  careerFields: string[];
  /** undefined: no LinkedIn field for this person (parents) */
  linkedin?: string;
  /** Students: whether they ticked "I'm 16 or older"; undefined for adults (no tick needed) */
  linkedinAgeOk?: boolean;
};

const initialState: ProfileState = { message: null, errors: {} };

const field =
  "mt-1 block w-full rounded border border-grey px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal disabled:bg-cream";

/**
 * Edit your own profile. Everything is optional.
 * Students change their avatar on its own page (/profile/avatar, from the pen on their picture),
 * so the builder's choices don't take up room here. Adults see their initials
 * until an admin adds a headshot.
 * "About You" is four white cards on a cream panel, each with a thick brand-color top edge and
 * a matching icon, like the project cards (for more color). Text stays black
 * on white, so contrast is unchanged; the colors are decoration, never the only signal.
 * readOnly: an admin using "View as" sees the form but can't change anything.
 */
export function ProfileForm({
  initial,
  hasAvatar,
  picture,
  readOnly,
}: {
  initial: ProfileValues;
  hasAvatar: boolean;
  picture: React.ReactNode;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveProfile, initialState);
  const [bio, setBio] = useState(initial.bio);
  // Changes since the last successful save: each edit counts up; a save that worked covers the
  // count it was sent with. A refused save (for example the safety filter) still counts as unsaved.
  const [edits, setEdits] = useState(0);
  const [sentAt, setSentAt] = useState(-1);
  useLeaveWarning(edits > 0 && !(state.message && sentAt === edits));
  const err = state.errors;
  const describedBy = (id: string, hint?: string) => [hint, err[id as keyof typeof err] ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

  return (
    <form action={formAction} onChange={() => setEdits((n) => n + 1)} onSubmit={() => setSentAt(edits)} className="mt-8 grid gap-10">
      {!hasAvatar && (
        <section aria-labelledby="picture-heading">
          <h2 id="picture-heading" className="font-display text-2xl font-black text-ink">
            Your Picture
          </h2>
          <div className="mt-4 flex items-center gap-4">
            {picture}
            <p className="text-ink">Your initials show for now. An admin will add your professional headshot later.</p>
          </div>
        </section>
      )}

      <section aria-labelledby="about-heading" className="rounded-lg bg-cream p-4 sm:p-6">
        <h2 id="about-heading" className="font-display text-2xl font-black text-ink">
          About You
        </h2>
        <p className="mt-1 text-ink">Everything here is optional. Only the Bright Path community can see it.</p>

        <fieldset disabled={readOnly} className="mt-5 grid gap-5 sm:grid-cols-2">
          <legend className="sr-only">About you</legend>

          <Card title="The Basics" icon={UserRound} edge="border-t-teal" iconColor="text-teal">
            <label className="font-bold text-ink">
              Nickname
              <input
                name="nickname"
                defaultValue={initial.nickname}
                maxLength={LIMITS.nickname}
                aria-describedby={describedBy("nickname", "nickname-hint")}
                className={field}
              />
              <span id="nickname-hint" className="mt-1 block font-normal text-ink/80">
                What should people call you?
              </span>
              <FieldError id="nickname" message={err.nickname} />
            </label>

            <label className="font-bold text-ink">
              Pronouns
              <input
                name="pronouns"
                defaultValue={initial.pronouns}
                maxLength={LIMITS.pronouns}
                list="pronoun-suggestions"
                aria-describedby={describedBy("pronouns", "pronouns-hint")}
                className={field}
              />
              <datalist id="pronoun-suggestions">
                {PRONOUN_SUGGESTIONS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
              <span id="pronouns-hint" className="mt-1 block font-normal text-ink/80">
                For example she/her, he/him or they/them.
              </span>
              <FieldError id="pronouns" message={err.pronouns} />
            </label>
          </Card>

          <Card title="Your Story" icon={PenLine} edge="border-t-brand" iconColor="text-brand">
            <label className="font-bold text-ink">
              Bio
              <textarea
                name="bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={LIMITS.bio}
                rows={5}
                aria-describedby={describedBy("bio", "bio-hint")}
                className={field}
              />
              <span id="bio-hint" className="mt-1 block font-normal text-ink/80">
                A few words about you. {bio.length} of {LIMITS.bio} characters.
              </span>
              <FieldError id="bio" message={err.bio} />
            </label>
          </Card>

          <Card title="What You’re Into" icon={Heart} edge="border-t-saffron" iconColor="text-ink">
            <label className="font-bold text-ink">
              Interests
              <input
                name="interests"
                defaultValue={initial.interests}
                maxLength={LIMITS.interests}
                aria-describedby={describedBy("interests", "interests-hint")}
                className={field}
              />
              <span id="interests-hint" className="mt-1 block font-normal text-ink/80">
                For example coding, soccer, drawing.
              </span>
              <FieldError id="interests" message={err.interests} />
            </label>

            <label className="font-bold text-ink">
              Ask me about&hellip;
              <input
                name="askMeAbout"
                defaultValue={initial.askMeAbout}
                maxLength={LIMITS.askMeAbout}
                aria-describedby={describedBy("askMeAbout", "ask-hint")}
                className={field}
              />
              <span id="ask-hint" className="mt-1 block font-normal text-ink/80">
                For example my dog, anime, or the best pastelitos in local time.
              </span>
              <FieldError id="askMeAbout" message={err.askMeAbout} />
            </label>
          </Card>

          <Card title="Career Curiosity" icon={Briefcase} edge="border-t-orchid" iconColor="text-orchid">
            <fieldset>
              <legend className="font-bold text-ink">Career fields I&rsquo;m curious about</legend>
              <div className="mt-2 grid gap-1">
                {CAREER_FIELDS.map((f) => (
                  <label key={f.value} className="flex min-h-11 items-center gap-3 text-ink">
                    <input
                      type="checkbox"
                      name="careerFields"
                      value={f.value}
                      defaultChecked={initial.careerFields.includes(f.value)}
                      className="size-5 accent-brand"
                    />
                    {/* The field's color, the same everywhere in the app; its name always shows */}
                    <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${fieldColor(f.value).dot}`} />
                    {f.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </Card>

          {initial.linkedin !== undefined && (
            // Adults (Dec 12), and students 16 or older once they tick it (Dec 14)
            <Card title="Professional Link" icon={Link2} edge="border-t-teal" iconColor="text-teal">
              <label className="font-bold text-ink">
                LinkedIn profile
                <input
                  name="linkedin"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  defaultValue={initial.linkedin}
                  aria-describedby={describedBy("linkedin", "linkedin-hint")}
                  className={field}
                />
                <span id="linkedin-hint" className="mt-1 block font-normal text-ink/80">
                  Your public LinkedIn page, like https://www.linkedin.com/in/your-name. It shows on your profile to
                  people in your Bright Path groups{initial.linkedinAgeOk !== undefined ? ", your mentor and your family" : ""}.
                </span>
                <FieldError id="linkedin" message={err.linkedin} />
              </label>
              {initial.linkedinAgeOk !== undefined && (
                // Students (Dec 8 and 14): LinkedIn's own minimum age is 16; the app never asks for a birth date
                <label className="mt-3 flex min-h-11 items-start gap-3 font-bold text-ink">
                  <input
                    type="checkbox"
                    name="linkedinAgeOk"
                    defaultChecked={initial.linkedinAgeOk}
                    aria-invalid={err.linkedinAgeOk ? true : undefined}
                    aria-describedby={err.linkedinAgeOk ? "linkedinAgeOk-error" : undefined}
                    className="mt-1 size-5 shrink-0 accent-brand"
                  />
                  <span>
                    I&rsquo;m 16 or older
                    <span className="block font-normal">LinkedIn is only for people 16 and older, so only add your link if you are.</span>
                    <FieldError id="linkedinAgeOk" message={err.linkedinAgeOk} />
                  </span>
                </label>
              )}
            </Card>
          )}
        </fieldset>

        <HelpNote className="mt-5">
          To keep everyone safe, profiles can&rsquo;t include phone numbers, emails, addresses or social media handles
          {initial.linkedin !== undefined ? ", and the only link allowed is your LinkedIn profile." : ", or links."}
        </HelpNote>
      </section>

      {err.form && (
        <p role="alert" className="font-bold text-cranberry">
          {err.form}
        </p>
      )}
      {Object.keys(err).length > 0 && !err.form && (
        <p role="alert" className="font-bold text-cranberry">
          Please fix the highlighted fields, then save again.
        </p>
      )}
      {state.message && (
        <p role="status" className="rounded border border-teal bg-cream p-3 font-bold text-ink">
          {state.message}
        </p>
      )}

      {!readOnly && (
        <button
          type="submit"
          disabled={pending}
          className="justify-self-start rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save my profile"}
        </button>
      )}
    </form>
  );
}

/**
 * One white card with a thick colored top edge and an icon, like the project cards.
 * Saffron's icon is black: saffron is too light for an icon on white, and only the edge needs color.
 */
function Card({
  title,
  icon: Icon,
  edge,
  iconColor,
  children,
}: {
  title: string;
  icon: LucideIcon;
  edge: string;
  iconColor: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`grid content-start gap-4 rounded-lg border border-t-8 border-grey/40 bg-white p-5 ${edge}`}>
      <h3 className="flex items-center gap-2 font-display text-xl font-black text-ink">
        <Icon aria-hidden="true" className={`size-6 shrink-0 ${iconColor}`} />
        {title}
      </h3>
      {children}
    </div>
  );
}

const LEAVE_MESSAGE = "You have changes you haven't saved. Leave this page without saving them?";

/**
 * While there are unsaved changes, ask before leaving My profile (from the code review, Nov 28):
 * the pen on their picture now opens the avatar page, which used to be part of this form. Covers
 * links in the app (checked before Next.js moves to the next page) and closing or reloading the tab.
 */
function useLeaveWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank") return;
      const url = new URL((link as HTMLAnchorElement).href, window.location.href);
      if (url.pathname === window.location.pathname) return; // a link to this same page
      if (!window.confirm(LEAVE_MESSAGE)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [unsaved]);
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span id={`${id}-error`} className="mt-1 block text-sm font-bold text-cranberry">
      <HelpLinkText text={message} />
    </span>
  );
}
