"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/roles";
import { readAvatar } from "@/lib/avatar-options";
import { moderate } from "@/lib/moderate";
import { CAREER_FIELDS, cleanLinkedIn, LIMITS, needsAgeTick, usesAvatar, usesLinkedIn } from "@/lib/profile-fields";

export type ProfileState = { message: string | null; errors: Partial<Record<FieldName, string>> };

type FieldName = "nickname" | "pronouns" | "bio" | "interests" | "askMeAbout" | "linkedin" | "linkedinAgeOk" | "form";

/** Profiles can't wait for a staff check, so the text isn't saved */
const HELD_IN_PROFILE = "A staff member would need to check this, so it wasn't saved. Please change it.";

const LABELS: Record<Exclude<FieldName, "form" | "linkedin" | "linkedinAgeOk">, string> = {
  nickname: "Nickname",
  pronouns: "Pronouns",
  bio: "Bio",
  interests: "Interests",
  askMeAbout: "Ask me about",
};

/**
 * Saves your own profile. Everything is optional.
 * - Text goes through automatic moderation, each field together with the ones
 *   before it, so a phone number split across fields is caught too. Profiles have no
 *   "held" state, so anything that isn't fine is not saved, with the reason.
 * - The avatar is saved on its own page (saveAvatar below, Nov 28).
 * - Saves through your own login, so the database rules only let you change your own
 *   profile, and only these fields.
 * - Blocked while an admin is using "View as" (it's read-only).
 */
export async function saveProfile(_previous: ProfileState, formData: FormData): Promise<ProfileState> {
  const me = await getCurrentProfile();
  if (!me?.profile) return { message: null, errors: { form: "Please log in again." } };
  if (me.viewingAs) return { message: null, errors: { form: "“View as” is read-only, so changes can't be saved." } };

  const errors: ProfileState["errors"] = {};
  const text: Record<Exclude<FieldName, "form" | "linkedin" | "linkedinAgeOk">, string | null> = {
    nickname: null,
    pronouns: null,
    bio: null,
    interests: null,
    askMeAbout: null,
  };

  for (const field of Object.keys(text) as (keyof typeof text)[]) {
    const value = String(formData.get(field) ?? "").replace(/\s+/g, " ").trim();
    if (!value) continue;
    if (value.length > LIMITS[field]) {
      errors[field] = `${LABELS[field]} needs to be ${LIMITS[field]} characters or fewer.`;
      continue;
    }
    const check = await moderate({
      text: value,
      kind: "profile",
      authorId: me.profile.id,
      recent: Object.values(text).filter((v): v is string => !!v),
      where: field,
    });
    if (check.outcome !== "sent") {
      errors[field] = `${LABELS[field]}: ${check.outcome === "held" && check.category !== "safety" ? HELD_IN_PROFILE : check.reason}`;
      continue;
    }
    text[field] = value;
  }

  // LinkedIn: adults only, and only a LinkedIn profile page. It's a link on purpose,
  // so it skips the automatic check's "no links" rule; the pattern is the check.
  let linkedin: string | null | undefined; // undefined: not this person's to set
  let ageOk = false;
  if (usesLinkedIn(me.profile.role)) {
    const typed = String(formData.get("linkedin") ?? "").trim();
    linkedin = typed ? cleanLinkedIn(typed) : null;
    ageOk = formData.get("linkedinAgeOk") === "on";
    if (typed && !linkedin) errors.linkedin = "LinkedIn: please paste your profile's address, like https://www.linkedin.com/in/your-name.";
    // Students: only with "I'm 16 or older" ticked (LinkedIn's own minimum age; no birth dates, Nov 6)
    else if (linkedin && needsAgeTick(me.profile.role) && !ageOk) {
      errors.linkedinAgeOk =
        "Please tick \u201cI\u2019m 16 or older\u201d to show your LinkedIn link, or empty the LinkedIn box to remove it. LinkedIn is only for people 16 and older.";
    }
  }

  if (Object.keys(errors).length > 0) return { message: null, errors };

  const allowed = new Set<string>(CAREER_FIELDS.map((f) => f.value));
  const careerFields = formData.getAll("careerFields").map(String).filter((v) => allowed.has(v));

  const update: Record<string, unknown> = {
    nickname: text.nickname,
    pronouns: text.pronouns,
    bio: text.bio,
    interests: text.interests,
    ask_me_about: text.askMeAbout,
    career_fields: [...new Set(careerFields)],
    ...(linkedin !== undefined ? { linkedin_url: linkedin } : {}),
    // The tick goes with the link: no link, no tick
    ...(linkedin !== undefined && needsAgeTick(me.profile.role) ? { linkedin_age_ok: !!linkedin && ageOk } : {}),
  };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(update).eq("id", me.profile.id);

  if (error) {
    console.error("Saving profile failed:", error.message);
    return { message: null, errors: { form: "Something went wrong, and your profile wasn't saved. Please try again." } };
  }

  revalidatePath("/", "layout"); // the header shows the new picture and name
  return { message: "Saved! Your profile is up to date.", errors: {} };
}

export type AvatarState = { message: string | null; error: string | null };

/**
 * Saves a student's avatar, from its own page (/profile/avatar, Nov 28). The choices are
 * checked against the curated lists (readAvatar); only students have avatars. Saves through
 * their own login, like saveProfile, and is blocked while an admin is using "View as".
 */
export async function saveAvatar(_previous: AvatarState, formData: FormData): Promise<AvatarState> {
  const me = await getCurrentProfile();
  if (!me?.profile) return { message: null, error: "Please log in again." };
  if (me.viewingAs) return { message: null, error: "“View as” is read-only, so changes can't be saved." };
  if (!usesAvatar(me.profile.role)) return { message: null, error: "Only students have avatars." };

  let raw: unknown = null;
  try {
    raw = JSON.parse(String(formData.get("avatar") ?? "null"));
  } catch {
    raw = null;
  }
  const avatar = readAvatar(raw);
  if (!avatar) return { message: null, error: "Something went wrong with those choices. Please try again." };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ avatar }).eq("id", me.profile.id);
  if (error) {
    console.error("Saving avatar failed:", error.message);
    return { message: null, error: "Something went wrong, and your avatar wasn't saved. Please try again." };
  }

  revalidatePath("/", "layout"); // the header and profile show the new avatar
  return { message: "Saved! Your new avatar shows everywhere in the app.", error: null };
}
