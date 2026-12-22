import type { Metadata } from "next";
import Link from "next/link";
import { Check, ExternalLink } from "lucide-react";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile, ROLE_LABEL, type MentorKind, type Role } from "@/lib/roles";
import { personTag } from "@/lib/people-labels";
import { careerFieldLabel, displayName } from "@/lib/profile-fields";
import { PORTFOLIO, STAGES } from "@/lib/my-path-data";
import { LoadingStatus } from "@/app/loading-status";
import { ProfileHeader } from "@/app/profile-header";
import { fieldColor } from "@/lib/field-colors";
import { throwIfTimedOut } from "@/lib/time-limits";
import { getMyBadges, getProfileBadges, type Badge } from "@/lib/badges";
import { BadgeGrid } from "@/app/badge-grid";

export const metadata: Metadata = { title: "Profile · Bright Path" };

type Params = Promise<{ id: string }>;

/**
 * Someone's profile, as others see it.
 * Read through the profile_cards view with your own login, so the database decides who
 * you can see (people you're connected to) and never returns email or phone. Students'
 * last names come back as an initial ("R.") unless you're them, their parent or an admin.
 * Anyone you can't see gets "not found", so the page doesn't reveal who exists.
 * Color pass 2: a black header card, interests and career fields as colored chips,
 * and "Ask me about" as a card with an orchid edge.
 */

/**
 * Interests are typed as one line ("coding, robotics, drawing"): shown as separate chips.
 * Repeats are shown once (ignoring capitals); the profile form's length limit keeps the list short.
 */
function splitInterests(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter((t) => {
      const key = t.toLowerCase();
      if (!t || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** Interest chips take turns through the brand colors, as outlines (black text on white) */
const CHIP_BORDERS = ["border-teal", "border-brand", "border-saffron", "border-magenta"];
export default function PersonPage({ params }: { params: Params }) {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Person params={params} />
      </Suspense>
    </main>
  );
}

type Card = {
  id: string;
  first_name: string;
  last_name: string;
  role: Role;
  avatar: unknown;
  bio: string | null;
  interests: string | null;
  nickname: string | null;
  pronouns: string | null;
  career_fields: string[] | null;
  ask_me_about: string | null;
  /** Adults', and a student's only once they ticked "I'm 16 or older" (the view decides) */
  linkedin_url: string | null;
  /** "Industry Mentor", "College Mentor" or "Peer Leader" in place of the role */
  mentor_kind: MentorKind | null;
  is_peer_leader: boolean | null;
};

async function Person({ params }: { params: Params }) {
  const me = await getCurrentProfile();
  if (!me) redirect("/login");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data: person, error } = await supabase
    .from("profile_cards")
    .select("id, first_name, last_name, role, avatar, bio, interests, nickname, pronouns, career_fields, ask_me_about, mentor_kind, is_peer_leader, linkedin_url")
    .eq("id", id)
    .maybeSingle<Card>();
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content
  // A failed lookup isn't "not found" (from the code review): say so instead
  if (error) {
    console.error("Loading a profile failed:", error.message);
    return (
      <p role="alert" className="font-bold text-ink">
        This profile couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  if (!person) notFound();

  const isMe = person.id === me.profile?.id;
  const roleLabel = personTag(person) ?? ROLE_LABEL[person.role];
  const fields = person.career_fields ?? [];

  const interests = person.interests ? splitInterests(person.interests) : [];

  // Their badges: others see them only if they chose to show them (the database decides).
  // On their own page they see what others see, or a note that they're hidden.
  let badges: Badge[] = [];
  let hiddenFromOthers = false;
  if (person.role === "student") {
    if (isMe) {
      const mine = await getMyBadges(person.id).catch(() => null);
      hiddenFromOthers = !!mine && !mine.showOnProfile && mine.badges.some((b) => b.earned);
      badges = mine?.showOnProfile ? mine.badges.filter((b) => b.earned) : [];
    } else {
      badges = await getProfileBadges(person.id, me.viewingAs !== null);
    }
  }

  // Their My Path: read through the my_path_cards view with your own login, so
  // the database decides what you see. Staff always see their direction; anyone who can see their
  // profile sees it if they show it there; their roadmap, values, mission and portfolio only if they
  // shares them with staff and their mentor (never parents). On their own page: what others see.
  // Not in "View as": the view answers for the admin's own login, which would show more than that
  // role sees (from the code review)
  const shared = person.role === "student" && !me.viewingAs ? await sharedPath(person.id, isMe) : null;

  return (
    <>
      <ProfileHeader
        person={person}
        name={displayName(person)}
        label={roleLabel /* their role even when it's them: this page shows how others see them */}
        pronouns={person.pronouns}
        field={fields[0] ?? null}
      />

      {isMe && (
        <p className="mt-4">
          <Link href="/profile" className="inline-block py-2 font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
            Edit my profile
          </Link>
        </p>
      )}

      <dl className="mt-8 grid gap-6">
        {person.bio && (
          <Item label="About" dot="bg-hotpink">
            <span className="text-lg">{person.bio}</span>
          </Item>
        )}
        {interests.length > 0 && (
          <Item label="Interests" dot="bg-teal">
            <ul className="mt-1 flex flex-wrap gap-2">
              {interests.map((t, i) => (
                <li key={t} className={`rounded border-2 ${CHIP_BORDERS[i % CHIP_BORDERS.length]} px-3 py-1 text-sm font-bold text-ink`}>
                  {t}
                </li>
              ))}
            </ul>
          </Item>
        )}
        {fields.length > 0 && (
          <Item label="Career fields I'm curious about" dot="bg-brand">
            <ul className="mt-1 flex flex-wrap gap-2">
              {fields.map((f) => (
                <li
                  key={f}
                  className={`inline-flex items-center gap-1.5 rounded border-2 ${fieldColor(f).border} px-3 py-1 text-sm font-bold text-ink`}
                >
                  <span aria-hidden="true" className={`size-2.5 rounded-full ${fieldColor(f).dot}`} />
                  {careerFieldLabel(f)}
                </li>
              ))}
            </ul>
          </Item>
        )}
        {badges.length > 0 && (
          <Item label="Badges" dot="bg-saffron">
            <BadgeGrid badges={badges} label={isMe ? "Your badges" : `${person.first_name}'s badges`} />
          </Item>
        )}
        {person.linkedin_url && (
          // The view returns a student's link only once they ticked "I'm 16 or older" (Dec 14)
          <Item label="LinkedIn" dot="bg-teal">
            <a
              href={person.linkedin_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 font-bold text-ink underline decoration-brand decoration-2 underline-offset-4"
            >
              {person.first_name}&rsquo;s LinkedIn profile
              <ExternalLink aria-hidden="true" className="size-4" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </Item>
        )}
        {person.ask_me_about && (
          <div className="rounded-lg border border-l-[6px] border-grey/40 border-l-orchid bg-white p-4">
            <dt className="text-xs font-bold uppercase tracking-[0.14em] text-ink">Ask me about</dt>
            <dd className="mt-1 font-display text-xl font-bold italic text-ink">{person.ask_me_about}</dd>
          </div>
        )}
      </dl>

      {shared?.direction && <DirectionSection direction={shared.direction} />}
      {shared?.path && <SharedPathSection path={shared.path} name={person.first_name} />}
      {shared?.pieces && <SharedPortfolioSection pieces={shared.pieces} name={person.first_name} />}

      {hiddenFromOthers && (
        <p className="mt-6 text-ink">
          Your badges are hidden from others.{" "}
          <Link href="/my-path#badges-heading" className="text-ink underline decoration-brand decoration-2 underline-offset-4">
            Change this in My Path
          </Link>
        </p>
      )}

      {!person.bio && interests.length === 0 && fields.length === 0 && !person.ask_me_about && badges.length === 0 && (
        <p className="mt-8 text-ink">{isMe ? "Your profile is empty for now." : "Nothing here yet."}</p>
      )}
    </>
  );
}

function Item({ label, dot, children }: { label: string; dot: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-ink">
        <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
        {label}
      </dt>
      <dd className="mt-1 text-ink">{children}</dd>
    </div>
  );
}

type SharedPath = {
  direction: { stage: string | null; choices: string[]; interests: string[] } | null;
  path: { now: string; near: string; later: string; values: string[]; mission: string } | null;
  /** The portfolio pieces they have done, by label */
  pieces: string[] | null;
};

/**
 * What this viewer may see of a student's My Path, through the my_path_cards view and the
 * portfolio rule (the database decides). null parts aren't shown. On their own page, only what they
 * shows everyone on their profile. Anything that can't load is simply left out.
 */
async function sharedPath(studentId: string, isMe: boolean): Promise<SharedPath | null> {
  const supabase = await createClient();
  const { data: m, error } = await supabase.from("my_path_cards").select("*").eq("student_id", studentId).maybeSingle();
  if (error) {
    console.error("Loading a shared path failed:", error.message);
    return null;
  }
  if (!m) return null;
  const choices = [m.first_choice, m.second_choice].filter((c): c is string => !!c);
  const interests = (m.interests as string[] | null) ?? [];
  const hasDirection = !!m.stage || choices.length > 0 || interests.length > 0;
  const direction = hasDirection && (!isMe || m.show_on_profile) ? { stage: (m.stage as string | null) ?? null, choices, interests } : null;
  const hasPath = !!(m.roadmap_now || m.roadmap_near || m.roadmap_later || m.mission || ((m.values_chosen as string[] | null) ?? []).length);
  const path =
    !isMe && hasPath
      ? {
          now: (m.roadmap_now as string | null) ?? "",
          near: (m.roadmap_near as string | null) ?? "",
          later: (m.roadmap_later as string | null) ?? "",
          values: (m.values_chosen as string[] | null) ?? [],
          mission: (m.mission as string | null) ?? "",
        }
      : null;
  let pieces: string[] | null = null;
  if (!isMe && m.share_portfolio) {
    const { data: items, error: itemsError } = await supabase
      .from("portfolio_items")
      .select("item_key, done_at")
      .eq("student_id", studentId)
      .not("done_at", "is", null);
    // A failed load leaves the section out, never "No pieces done yet" (from the code review)
    if (itemsError) {
      console.error("Loading a shared portfolio failed:", itemsError.message);
      return { direction, path, pieces: null };
    }
    const labels = new Map(Object.values(PORTFOLIO).flat().map((i) => [i.key, i.label]));
    pieces = (items ?? []).flatMap((i) => (labels.has(i.item_key as string) ? [labels.get(i.item_key as string)!] : []));
  }
  return { direction, path, pieces };
}

const sectionCard = "mt-6 rounded-lg border border-grey/40 bg-white p-5 text-ink";
const sectionTitle = "font-display text-xl font-black text-ink";

function DirectionSection({ direction }: { direction: NonNullable<SharedPath["direction"]> }) {
  const stage = STAGES.find((x) => x.value === direction.stage);
  return (
    <section aria-labelledby="direction-heading" className={sectionCard}>
      <h2 id="direction-heading" className={sectionTitle}>
        Career Direction
      </h2>
      {stage && (
        <p className="mt-2">
          <b>{stage.label}:</b> {stage.description}
        </p>
      )}
      {direction.choices.length > 0 && (
        <ul aria-label="Career choices" className="mt-3 flex flex-wrap gap-2">
          {direction.choices.map((c, i) => (
            <li key={c} className={`inline-flex items-center gap-2 rounded border-2 ${fieldColor(c).border} px-2 py-0.5 text-sm font-bold`}>
              <span aria-hidden="true" className={`size-2.5 rounded-full ${fieldColor(c).dot}`} />
              {i === 0 ? "1st" : "2nd"}: {careerFieldLabel(c)}
            </li>
          ))}
        </ul>
      )}
      {direction.interests.length > 0 && (
        <p className="mt-3 text-sm">
          <b>Interests:</b> {direction.interests.join(", ")}
        </p>
      )}
    </section>
  );
}

function SharedPathSection({ path, name }: { path: NonNullable<SharedPath["path"]>; name: string }) {
  const roadmap = [
    { label: "Now", text: path.now },
    { label: "Next", text: path.near },
    { label: "Later", text: path.later },
  ].filter((r) => r.text);
  return (
    <section aria-labelledby="shared-path-heading" className={sectionCard}>
      <h2 id="shared-path-heading" className={sectionTitle}>
        Roadmap, Values and Mission
      </h2>
      <p className="mt-1 text-sm">{name} is sharing this with the Bright Path staff and their mentor.</p>
      {roadmap.length > 0 && (
        <dl className="mt-3 grid gap-2">
          {roadmap.map((r) => (
            <div key={r.label}>
              <dt className="font-bold">{r.label}</dt>
              <dd className="whitespace-pre-line">{r.text}</dd>
            </div>
          ))}
        </dl>
      )}
      {path.values.length > 0 && (
        <p className="mt-3">
          <b>Values:</b> {path.values.join(", ")}
        </p>
      )}
      {path.mission && (
        <blockquote className="mt-3 border-l-4 border-brand pl-4 font-display text-lg font-bold italic">&ldquo;{path.mission}&rdquo;</blockquote>
      )}
    </section>
  );
}

function SharedPortfolioSection({ pieces, name }: { pieces: string[]; name: string }) {
  return (
    <section aria-labelledby="shared-portfolio-heading" className={sectionCard}>
      <h2 id="shared-portfolio-heading" className={sectionTitle}>
        Portfolio
      </h2>
      <p className="mt-1 text-sm">{name} is sharing this with the Bright Path staff and their mentor.</p>
      {pieces.length === 0 ? (
        <p className="mt-3">No pieces done yet.</p>
      ) : (
        <ul className="mt-3 grid gap-1">
          {pieces.map((label) => (
            <li key={label} className="flex items-center gap-2">
              <Check aria-hidden="true" className="size-4 text-teal" />
              {label}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
