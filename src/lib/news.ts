import { supabase as adminDb } from "@/lib/clients";
import { connectedClassIds } from "@/lib/connections";
import type { Profile } from "@/lib/roles";
import type { NewsKind } from "@/lib/news-kinds";

/**
 * News: official posts from the program. Only admins post (decided Nov 9).
 * Each post is for everyone, or for one program.
 * (The kinds, labels and colors are in src/lib/news-kinds.ts, so the browser can use them.)
 */
export { isNewsKind, KIND_BAR, KIND_DOT, KIND_LABEL, KIND_TOP, NEWS_KINDS, type NewsKind } from "@/lib/news-kinds";

export type NewsPost = {
  id: string;
  kind: NewsKind;
  title: string;
  body: string;
  class_id: string | null;
  image_url: string | null;
  image_alt: string | null;
  created_at: string;
  program: string | null; // the program's name, when the post is for one program
};

/** The news this person can see, newest first, optionally only one kind. */
export async function getNewsFor(profile: Profile, kind?: NewsKind): Promise<NewsPost[]> {
  // The same as the database's can_see_class rule (mentors see no group news for now)
  const classIds = await connectedClassIds(profile, { includeMentees: false });

  let query = adminDb
    .from("news")
    .select("id, kind, title, body, class_id, image_url, image_alt, created_at, classes(name)")
    .order("created_at", { ascending: false })
    .limit(50);

  if (kind) query = query.eq("kind", kind);
  if (classIds !== null) {
    query =
      classIds.length > 0
        ? query.or(`class_id.is.null,class_id.in.(${classIds.join(",")})`)
        : query.is("class_id", null);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Loading news failed:", error.message);
    return [];
  }

  type Row = Omit<NewsPost, "program"> & { classes: { name: string } | { name: string }[] | null };
  return ((data ?? []) as unknown as Row[]).map(({ classes, ...post }) => {
    const program = Array.isArray(classes) ? classes[0]?.name : classes?.name;
    return { ...post, program: program ?? null };
  });
}

/** The programs an admin can post to (for the "Who is it for?" choice). */
export async function listPrograms(): Promise<{ id: string; name: string }[]> {
  const { data } = await adminDb.from("classes").select("id, name").eq("kind", "career").order("name");
  return data ?? [];
}

/** "Nov 7, 2026", in Eastern time (project rule: times are shown in Eastern time). */
export function formatNewsDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}
