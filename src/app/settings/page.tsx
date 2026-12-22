import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { supabase as adminDb } from "@/lib/clients";
import { getCurrentProfile } from "@/lib/roles";
import { alertsOn } from "@/lib/alert-rules";
import { QUIET_HOURS_TEXT, quietFor } from "@/lib/quiet-hours";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Notification Settings · Bright Path" };

/**
 * Notification Settings, for every role, from the account menu:
 * emails on or off, new-message alerts on or off (not parents), texts (coming soon, waiting for the
 * US carrier registration), and the quiet hours.
 */
export default function SettingsPage() {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-12">
      <PageHeading eyebrow="Your account" title="Notification Settings" description="Choose how the app lets you know about things." />
      <Suspense fallback={<LoadingStatus />}>
        <Settings />
      </Suspense>
    </main>
  );
}

/** What "Emails from the Bright Path team" means for each role */
const EMAIL_WHAT = {
  student: "Announcements from the Bright Path team, and new-message alerts if you turn them on below.",
  parent: "Announcements and messages to parents. You can always read messages in the app too.",
  mentor: "Announcements from the Bright Path team, and new-message alerts if you turn them on below.",
  instructor: "Announcements, and new-message alerts if they're on below.",
  admin: "Announcements. Safety alerts always come, whatever you choose here.",
} as const;

async function Settings() {
  const me = await getCurrentProfile();
  if (!me) redirect("/login");
  if (!me.profile) redirect("/account");
  const profile = me.profile;

  // Their own settings (read with the secret key, only for the person logged in, or the demo person
  // while an admin uses "View as")
  const { data, error } = await adminDb.from("profiles").select("email_opt_in, message_alerts").eq("id", profile.id).maybeSingle();
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not the wrong settings
  if (error || !data) throw new Error(`Loading notification settings failed: ${error?.message ?? "no profile"}`);

  return (
    <>
      <SettingsForm
        emailOn={data.email_opt_in as boolean}
        alertsOn={alertsOn(profile.role, data.message_alerts as boolean | null)}
        showAlerts={profile.role !== "parent" && profile.role !== "admin"}
        emailWhat={EMAIL_WHAT[profile.role]}
        readOnly={me.viewingAs !== null}
      />

      <section aria-labelledby="texts-heading" className="mt-10">
        <h2 id="texts-heading" className="font-display text-2xl font-black text-ink">
          Texts
        </h2>
        <p className="mt-2 text-ink">Text messages are coming soon. For now, everything comes by email or in the app.</p>
      </section>

      <section aria-labelledby="quiet-heading" className="mt-8">
        <h2 id="quiet-heading" className="font-display text-2xl font-black text-ink">
          Quiet Hours
        </h2>
        <p className="mt-2 text-ink">{QUIET_HOURS_TEXT[profile.role === "parent" ? "parent" : quietFor(profile.role)]}</p>
      </section>
    </>
  );
}
