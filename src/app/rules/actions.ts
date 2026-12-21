"use server";

import { redirect } from "next/navigation";
import { supabase as adminDb } from "@/lib/clients";
import { RULES_VERSION, safeNext } from "@/lib/community-rules-text";
import { getLoginForRules, HOME } from "@/lib/roles";

/**
 * "I agree" on the community rules: records when the person who is logged in agreed,
 * and to which version, then takes them on to the page they were opening (or their home page).
 * Only their own profile, and only here on our server (the database won't let the browser set
 * it). The only action that skips the rules check (getLoginForRules), since it's how you pass it.
 * For an admin using "View as", the agreement is the admin's own, so it's recorded for them.
 */
export async function agreeToRules(formData: FormData): Promise<void> {
  const me = await getLoginForRules();
  if (!me) redirect("/login");
  if (!me.realProfile) redirect("/account");
  const next = safeNext(formData.get("next"));
  const again = next ? `&next=${encodeURIComponent(next)}` : "";
  // "I've read the community rules" must be ticked (the browser checks too: Nov 27)
  if (formData.get("read") !== "on") redirect(`/rules?problem=read${again}`);

  const { error } = await adminDb
    .from("profiles")
    .update({ rules_accepted_at: new Date().toISOString(), rules_version: RULES_VERSION })
    .eq("id", me.realProfile.id);
  if (error) {
    console.error("Saving the community rules agreement failed:", error.message);
    redirect(`/rules?problem=save${again}`);
  }
  redirect(next ?? HOME[me.realProfile.role]);
}
