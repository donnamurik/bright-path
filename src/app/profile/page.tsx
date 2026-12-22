import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { supabase as adminDb } from "@/lib/clients";
import { getCurrentProfile } from "@/lib/roles";
import { displayName, needsAgeTick, usesAvatar, usesLinkedIn } from "@/lib/profile-fields";
import { TIER_LABEL } from "@/lib/people-labels";
import { ProfileHeader } from "@/app/profile-header";
import { LoadingStatus } from "@/app/loading-status";
import { PersonPicture } from "@/app/person-picture";
import { ProfileForm } from "./profile-form";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "My Profile · Bright Path" };

/**
 * Your own profile, for every role. Reached from the account menu.
 * Students change their avatar from the pen on their picture (/profile/avatar, Nov 28); everyone
 * can add a nickname, pronouns, bio, interests, career fields and "ask me about". All optional.
 */
export default function ProfilePage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <MyProfile />
      </Suspense>
    </main>
  );
}

async function MyProfile() {
  const me = await getCurrentProfile();
  if (!me) redirect("/login");
  if (!me.profile) redirect("/account");
  const profile = me.profile;

  // Your own full profile (read with the secret key, only for the person logged in,
  // or the demo person while an admin uses "View as")
  const { data, error } = await adminDb
    .from("profiles")
    .select("nickname, pronouns, bio, interests, ask_me_about, career_fields, avatar, linkedin_url, linkedin_age_ok")
    .eq("id", profile.id)
    .maybeSingle();
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content
  // Never an empty form they could save over their profile with (from the code review)
  if (error || !data) {
    if (error) console.error("Loading a profile failed:", error.message);
    return (
      <p role="alert" className="font-bold text-ink">
        Your profile couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }

  return (
    <>
      {/* The black header card (color pass 2): how they show up, at a glance */}
      <ProfileHeader
        person={{ ...profile, nickname: data?.nickname ?? profile.nickname, avatar: data?.avatar ?? profile.avatar }}
        name={displayName({ ...profile, nickname: data?.nickname ?? profile.nickname })}
        label="My Profile"
        pronouns={data?.pronouns}
        chips={profile.tier ? [TIER_LABEL[profile.tier]] : []}
        field={((data?.career_fields as string[] | null) ?? [])[0] ?? null}
        editAvatarHref={usesAvatar(profile.role) ? "/profile/avatar" : undefined}
      />
      <p className="mt-4 text-ink">This is how you show up in the Bright Path community.</p>
      <p className="mt-1">
        <Link
          href={`/people/${profile.id}`}
          className="inline-block py-2 font-bold text-ink underline decoration-brand decoration-2 underline-offset-4"
        >
          See how others see your profile
        </Link>
      </p>
      <ProfileForm
        hasAvatar={usesAvatar(profile.role)}
        picture={<PersonPicture person={profile} size="lg" />}
        readOnly={me.viewingAs !== null}
        initial={{
          nickname: data?.nickname ?? "",
          pronouns: data?.pronouns ?? "",
          bio: data?.bio ?? "",
          interests: data?.interests ?? "",
          askMeAbout: data?.ask_me_about ?? "",
          careerFields: (data?.career_fields as string[] | null) ?? [],
          ...(usesLinkedIn(profile.role) ? { linkedin: (data?.linkedin_url as string | null) ?? "" } : {}),
          ...(needsAgeTick(profile.role) ? { linkedinAgeOk: !!data?.linkedin_age_ok } : {}),
        }}
      />
    </>
  );
}
