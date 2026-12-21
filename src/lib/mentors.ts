import { createClient } from "@/lib/supabase/server";
import type { MentorKind, Role } from "@/lib/roles";

/**
 * Mentor pairings. Read with the logged-in person's own connection, through
 * the mentor_links rules and the profile_cards view, so the database decides what they
 * can see and never returns email or phone.
 */

/** What we show about a person on a card: never email or phone. */
export type Card = {
  id: string;
  first_name: string;
  last_name: string;
  role: Role;
  avatar: unknown;
  nickname: string | null;
  pronouns: string | null;
  bio: string | null;
  interests: string | null;
  // The tag on the card: "Industry Mentor", "College Mentor" or "Peer Leader"
  mentor_kind: MentorKind | null;
  is_peer_leader: boolean;
};

const CARD_FIELDS =
  "id, first_name, last_name, role, avatar, nickname, pronouns, bio, interests, mentor_kind, is_peer_leader";

/**
 * A mentor's mentees (card details only).
 * Call it only after requireRole("mentor"), with that mentor's own profile id.
 */
export async function getMentees(mentorProfileId: string): Promise<Card[]> {
  const supabase = await createClient();
  const { data: links } = await supabase.from("mentor_links").select("student_id").eq("mentor_id", mentorProfileId);

  const ids = (links ?? []).map((l) => l.student_id as string);
  if (ids.length === 0) return [];

  const { data } = await supabase.from("profile_cards").select(CARD_FIELDS).in("id", ids).order("first_name");
  return (data ?? []) as Card[];
}

/**
 * A student's mentor (card details only), or null if she doesn't have one yet.
 * Call it only after requireRole("student"), with that student's own profile id.
 */
export async function getMentor(studentProfileId: string): Promise<Card | null> {
  const supabase = await createClient();
  const { data: link } = await supabase
    .from("mentor_links")
    .select("mentor_id")
    .eq("student_id", studentProfileId)
    .maybeSingle();
  if (!link) return null;

  const { data } = await supabase.from("profile_cards").select(CARD_FIELDS).eq("id", link.mentor_id).maybeSingle();
  return (data as Card) ?? null;
}
