import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { supabase as adminDb } from "@/lib/clients";
import { getCurrentProfile } from "@/lib/roles";
import { DEFAULT_AVATAR, readAvatar } from "@/lib/avatar-options";
import { usesAvatar } from "@/lib/profile-fields";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { throwIfTimedOut } from "@/lib/time-limits";
import { AvatarForm } from "./avatar-form";

export const metadata: Metadata = { title: "Edit My Avatar · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * A student's avatar builder, on its own page (Nov 28). Opened from the pen on their
 * picture at the top of My profile, so the profile page isn't taken up by every choice
 * (hair and head coverings, skin tone, face, clothes, background). Only students have avatars;
 * anyone else is sent back to My profile.
 */
export default function AvatarPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <EditAvatar />
      </Suspense>
    </main>
  );
}

async function EditAvatar() {
  const me = await getCurrentProfile();
  if (!me) redirect("/login");
  if (!me.profile) redirect("/account");
  if (!usesAvatar(me.profile.role)) redirect("/profile");

  // Their own avatar (read with the secret key, only for the person logged in, or the demo
  // person while an admin uses "View as")
  const { data } = await adminDb.from("profiles").select("avatar").eq("id", me.profile.id).maybeSingle();
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not the default avatar

  return (
    <>
      <PageHeading eyebrow="My Profile" title="Edit My Avatar" description="Make it look like you. You can change it any time." />
      <p className="mt-4">
        <Link href="/profile" className={link + " inline-flex min-h-11 items-center"}>
          Back to my profile
        </Link>
      </p>
      <AvatarForm initial={readAvatar(data?.avatar) ?? DEFAULT_AVATAR} readOnly={me.viewingAs !== null} />
    </>
  );
}
