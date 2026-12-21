"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { isProgramLink, PROGRAM_LINK_INFO, PROGRAM_LINK_KEYS, type ProgramLinkKey } from "@/lib/program-link-info";
import { getEditor } from "@/lib/roles";
import { cleanText } from "@/lib/text";

export type ProgramLinksFormState = {
  error: string | null;
  message: string | null;
  values?: Record<ProgramLinkKey, string>;
};

/**
 * Bright Path Links: the links to the sign-up system and the Bright Path site. Admins only, not
 * in "View as". Only https:// addresses on example.org or a subdomain (the database checks
 * the same). An empty box removes that link, and it disappears from everyone's list.
 */
export async function saveProgramLinks(_previous: ProgramLinksFormState, formData: FormData): Promise<ProgramLinksFormState> {
  const values = Object.fromEntries(PROGRAM_LINK_KEYS.map((k) => [k, cleanText(formData.get(k)).trim()])) as Record<ProgramLinkKey, string>;
  const fail = (error: string): ProgramLinksFormState => ({ error, message: null, values });

  const editor = await getEditor();
  if ("error" in editor) return fail(editor.error);
  if (editor.profile.role !== "admin") return fail("Only admins can change the Bright Path links.");
  const wrong = PROGRAM_LINK_KEYS.find((k) => values[k] && !isProgramLink(values[k]));
  if (wrong) {
    return fail(`The ${PROGRAM_LINK_INFO[wrong].adminLabel} link needs to start with https:// and be a example.org address.`);
  }

  const { error } = await adminDb.from("program_links").upsert(
    {
      id: true,
      signup_url: values.signup || null,
      site_url: values.site || null,
      mentor_apply_url: values.mentor_apply || null,
      updated_at: new Date().toISOString(),
      updated_by: editor.profile.id,
    },
    { onConflict: "id" },
  );
  if (error) {
    console.error("Saving the Bright Path links failed:", error.message);
    return fail("Something went wrong, and nothing was saved. Please try again.");
  }
  // Only this page: the home pages and Resources read the links fresh on every visit
  revalidatePath("/admin");
  revalidatePath("/admin/links");
  return { error: null, message: "Saved. Everyone sees their links on Resources, under Bright Path Links." };
}
