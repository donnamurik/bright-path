import { supabase as adminDb } from "@/lib/clients";
import type { Stage } from "@/lib/my-path-data";
import type { Profile } from "@/lib/roles";

/**
 * My Path: one student's own answers and portfolio ticks, for their own My Path page (or
 * the demo student, for an admin using "View as", read only). What others may see of it (
 * Dec 10) is in the my_path_cards view (supabase/add-my-path-sharing.sql), src/lib/my-students.ts
 * and sharedPath in src/app/people/[id]/page.tsx: change all three together.
 */
export type MyPath = {
  firstChoice: string | null;
  secondChoice: string | null;
  stage: Stage | null;
  interests: string[];
  roadmapNow: string;
  roadmapNear: string;
  roadmapLater: string;
  values: string[];
  mission: string;
  /** Their sharing switches, all off until they turn them on */
  sharing: { onProfile: boolean; sharePath: boolean; sharePortfolio: boolean };
  /** Their portfolio ticks and notes, by item key */
  items: Map<string, { done: boolean; note: string }>;
};

/**
 * Just what their home page needs: their first cluster choice and which portfolio pieces
 * are done. Reads no private text. Throws if the database fails.
 */
export async function getPortfolioSummary(
  profile: Profile,
): Promise<{ firstChoice: string | null; items: Map<string, { done: boolean }> }> {
  const [path, items] = await Promise.all([
    adminDb.from("my_path").select("first_choice").eq("student_id", profile.id).maybeSingle(),
    adminDb.from("portfolio_items").select("item_key, done_at").eq("student_id", profile.id),
  ]);
  const error = path.error ?? items.error;
  if (error) {
    console.error("Loading the portfolio summary failed:", error.message);
    throw new Error("Loading the portfolio summary failed");
  }
  return {
    firstChoice: (path.data?.first_choice as string | null) ?? null,
    items: new Map((items.data ?? []).map((i) => [i.item_key as string, { done: !!i.done_at }])),
  };
}

/** Their My Path (empty if they haven't started). Throws if the database fails, so the page shows "couldn't load". */
export async function getMyPath(profile: Profile): Promise<MyPath> {
  const [path, items] = await Promise.all([
    adminDb.from("my_path").select("*").eq("student_id", profile.id).maybeSingle(),
    adminDb.from("portfolio_items").select("item_key, done_at, note").eq("student_id", profile.id),
  ]);
  const error = path.error ?? items.error;
  if (error) {
    console.error("Loading My Path failed:", error.message);
    throw new Error("Loading My Path failed");
  }
  const p = path.data;
  return {
    firstChoice: (p?.first_choice as string | null) ?? null,
    secondChoice: (p?.second_choice as string | null) ?? null,
    stage: (p?.stage as Stage | null) ?? null,
    interests: (p?.interests as string[] | null) ?? [],
    roadmapNow: (p?.roadmap_now as string | null) ?? "",
    roadmapNear: (p?.roadmap_near as string | null) ?? "",
    roadmapLater: (p?.roadmap_later as string | null) ?? "",
    values: (p?.values_chosen as string[] | null) ?? [],
    mission: (p?.mission as string | null) ?? "",
    sharing: {
      onProfile: !!p?.show_on_profile,
      sharePath: !!p?.share_path,
      sharePortfolio: !!p?.share_portfolio,
    },
    items: new Map(
      (items.data ?? []).map((i) => [i.item_key as string, { done: !!i.done_at, note: (i.note as string | null) ?? "" }]),
    ),
  };
}
