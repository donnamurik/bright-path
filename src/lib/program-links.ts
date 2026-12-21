import { supabase as adminDb } from "@/lib/clients";
import { OFFICIAL_PROGRAM_LINKS, type ProgramLinks } from "@/lib/program-link-info";

/** The labels, who sees what, and the link check are in program-link-info.ts */

/**
 * The program's links (one row). Public pages, so every logged-in person may read them (the
 * database rule says the same). If they couldn't load, or were never saved, the official links
 * (OFFICIAL_PROGRAM_LINKS), so nobody loses them. A box an admin cleared stays empty (hidden).
 */
export async function getProgramLinks(): Promise<ProgramLinks> {
  const { data, error } = await adminDb
    .from("program_links")
    .select("signup_url, site_url, mentor_apply_url")
    .maybeSingle();
  if (error) {
    console.error("Loading the program's links failed:", error.message);
    return OFFICIAL_PROGRAM_LINKS;
  }
  if (!data) return OFFICIAL_PROGRAM_LINKS;
  return {
    signup: data.signup_url ?? null,
    site: data.site_url ?? null,
    mentor_apply: data.mentor_apply_url ?? null,
  };
}
