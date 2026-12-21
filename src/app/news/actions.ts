"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { requireAdmin } from "@/lib/admin";
import { isNewsKind } from "@/lib/news";

export type NewPostState = { message: string | null; error: string | null };

/**
 * An admin adds a News post. Only admins post (decided Nov 9).
 * requireAdmin also blocks admins who are using "View as" (it's read-only).
 */
export async function createNewsPost(_previous: NewPostState, formData: FormData): Promise<NewPostState> {
  const { profile } = await requireAdmin();

  const kind = String(formData.get("kind") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const programId = String(formData.get("programId") ?? "");

  if (!isNewsKind(kind)) return { message: null, error: "Please choose what kind of post this is." };
  if (!title) return { message: null, error: "Please add a title." };
  if (title.length > 120) return { message: null, error: "The title needs to be 120 characters or fewer." };
  if (!body) return { message: null, error: "Please add the text of the post." };
  if (body.length > 2000) return { message: null, error: "The text needs to be 2,000 characters or fewer." };

  // "Everyone" sends an empty value; otherwise check the program really exists
  let classId: string | null = null;
  if (programId) {
    // Career groups only: News isn't posted to morning peer groups (Dec 16, from the code review)
    const { data: program } = await adminDb.from("classes").select("id").eq("id", programId).eq("kind", "career").maybeSingle();
    if (!program) return { message: null, error: "That program wasn't found." };
    classId = program.id;
  }

  const { error } = await adminDb
    .from("news")
    .insert({ kind, title, body, class_id: classId, author_id: profile.id });

  if (error) {
    console.error("Posting news failed:", error.message);
    return { message: null, error: "Something went wrong, and the post wasn't saved. Please try again." };
  }

  revalidatePath("/news");
  return { message: `Posted "${title}" to News.`, error: null };
}
