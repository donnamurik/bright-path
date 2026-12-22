import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { supabase as adminDb } from "@/lib/clients";
import { createClient } from "@/lib/supabase/server";
import { isViewableRole, VIEW_AS_COOKIE, type ViewableRole } from "@/lib/view-as";
import { throwIfTimedOut, TOOK_TOO_LONG } from "@/lib/time-limits";
import { PATH_HEADER, rulesAccepted, rulesExempt } from "@/lib/community-rules-text";

/** Demo emails end like this (same as DEMO_EMAIL_ENDING in src/lib/demo.ts). */
const DEMO_EMAIL_ENDING = "@messagebird.dev";

export type Role = "student" | "parent" | "instructor" | "admin" | "mentor";

/**
 * The word people see for each role. Inside the code and database the role is still
 * called "instructor", but on screen it's "facilitator" (decided Nov 6).
 * Use this whenever a role is shown to someone.
 */
export const ROLE_LABEL: Record<Role, string> = {
  student: "student",
  parent: "parent",
  instructor: "facilitator",
  admin: "admin",
  mentor: "mentor",
};

/** Each role's home page. */
export const HOME: Record<Role, string> = {
  student: "/student",
  parent: "/parent",
  instructor: "/facilitator",
  admin: "/admin",
  mentor: "/mentor",
};

export type Profile = {
  id: string;
  first_name: string;
  last_name: string;
  role: Role;
  email: string | null;
  nickname: string | null; // "What should people call you?"
  avatar: unknown; // avatar builder choices (see src/lib/avatar-options.ts)
  /** Students: "9-10" or "11-12"; set by admins */
  tier: Tier | null;
  /** Mentors: industry mentor or college mentor; set by admins */
  mentor_kind: MentorKind | null;
  /** Mentors: the affidavit is signed; set by admins */
  screening_complete: boolean;
  /** Mentors: training course certificate received (80% to pass); set by admins */
  certificate_received: boolean;
  /**
   * Mentors: cleared for contact with students. Worked out by the database: true only when both
   * steps above are done. Nobody sets it directly.
   */
  training_complete: boolean;
  /** Someone who is also a student in the program: a student's protections apply (set by admins) */
  is_participant: boolean;
  /** Students: one-on-one messages with other students turned on (off by default, their choice) */
  direct_messages_on: boolean;
  /** Community rules: when they last agreed, and to which version (empty: not yet) */
  rules_accepted_at: string | null;
  rules_version: number | null;
  /** When the account was made (the student home's profile nudge shows in their first 30 days, Dec 2) */
  created_at?: string;
  /** Students: may post photos in Community (an admin ticks it from the organization's media release, Dec 9) */
  photo_permission?: boolean;
  /** Students: a peer leader (an admin ticks it, Dec 3); they see the peer leader huddles (Dec 15) */
  is_peer_leader?: boolean;
};

export type Tier = "9-10" | "11-12";
export type MentorKind = "industry" | "college";

export const PROFILE_FIELDS =
  "id, first_name, last_name, role, email, nickname, avatar, tier, mentor_kind, screening_complete, certificate_received, training_complete, is_participant, direct_messages_on, rules_accepted_at, rules_version, created_at, photo_permission, is_peer_leader";

/**
 * Who is logged in, and what's their profile?
 *  - null                      → nobody is logged in
 *  - { user, profile: null }   → logged in, but the login isn't linked to a profile yet
 *
 * "View as": when a real admin has picked a role in the account menu,
 * `profile` is a DEMO person with that role, so every page shows what that role sees.
 *  - realProfile → the person who actually logged in (the admin)
 *  - viewingAs   → the role being viewed, or null in the normal case
 * The cookie is only honored after checking that the real login is an admin.
 *
 * The role is read with the secret key (server only), because the database's
 * security rules don't let logins read profiles yet).
 * cache() means it's only looked up once per page load, however many times it's called.
 *
 * Community rules first: until the person who logged in has agreed to the current
 * version, this sends them to the welcome steps (see rulesGate below). Only the welcome pages and "I
 * agree" use getLoginForRules, which skips that.
 */
export const getCurrentProfile = cache(async () => {
  const me = await lookUpLogin();
  if (me?.realProfile && !rulesAccepted(me.realProfile)) await rulesGate(!!me.realProfile.rules_accepted_at);
  return me;
});

/** For the welcome steps (/welcome, /rules) and "I agree" only: who is logged in, without the rules check. */
export const getLoginForRules = cache(async () => lookUpLogin());

/**
 * Someone logged in hasn't agreed to the community rules. It's checked where every
 * page, action and data request already looks up the login, so nothing can be missed:
 *  - Actions (forms and buttons) always go to /welcome, whatever page they're sent from: an
 *    action is picked by its own ID, not the page address, so the address can't be trusted
 *    here. "I agree" uses getLoginForRules instead. Logging out doesn't look up the profile.
 *  - Data requests (/api/...) aren't sent a page they can't read: profileWithRole answers
 *    "not allowed" instead.
 *  - Pages go to /welcome (step 1, then /rules), except those two and logging in. Afterwards they're sent
 *    on to the page they asked for (?next=).
 *  - If the proxy didn't say which page is open, a page isn't redirected (so the welcome can never
 *    send itself to itself in a loop); actions above are still stopped.
 * For an admin using "View as", it's the admin's own agreement that counts.
 * Someone who agreed to an earlier version (the rules changed) skips the welcome's step 1 and
 * goes straight to the rules, which say they've been updated (from the code review).
 */
async function rulesGate(agreedBefore: boolean): Promise<void> {
  const start = agreedBefore ? "/rules" : "/welcome";
  const requestHeaders = await headers();
  if (requestHeaders.has("next-action")) redirect(start);
  const path = requestHeaders.get(PATH_HEADER);
  if (!path) {
    console.error("The community rules check didn't know which page was open (no proxy header).");
    return;
  }
  if (path.startsWith("/api/") || rulesExempt(path)) return;
  // Step 1 of the welcome: Our Promises, then the rules (Nov 27)
  redirect(`${start}?next=${encodeURIComponent(path)}`);
}

async function lookUpLogin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  throwIfTimedOut();
  if (!user) return null;

  const { data: profile, error } = await adminDb
    .from("profiles")
    .select(PROFILE_FIELDS)
    .eq("user_id", user.id)
    .maybeSingle<Profile>();
  // A slow database must never look like "logged out" or "no profile"
  throwIfTimedOut();
  // Nor may any other database problem (for example a column that doesn't exist yet): fail
  // clearly instead of sending everyone to /account as if their login had no profile
  if (error) throw new Error(`Loading the profile failed: ${error.message}`);

  if (profile?.role === "admin") {
    const viewAs = (await cookies()).get(VIEW_AS_COOKIE)?.value;
    if (isViewableRole(viewAs)) {
      const demo = await demoProfileFor(viewAs);
      if (demo) return { user, profile: demo, realProfile: profile, viewingAs: viewAs };
    }
  }

  return { user, profile: profile ?? null, realProfile: profile ?? null, viewingAs: null };
}

/**
 * For the parts every page shares (the header, the menu, the footer): the same as
 * getCurrentProfile, but if the login lookup took too long it returns undefined, and that part
 * hides for this visit instead of taking down the whole page or wrongly showing "Log In"
 *. The page itself still shows "Taking Longer Than Usual" with Try Again.
 */
export async function getCurrentProfileOrHide(): Promise<Awaited<ReturnType<typeof getCurrentProfile>> | undefined> {
  try {
    return await getCurrentProfile();
  } catch (error) {
    if (error instanceof Error && error.message === TOOK_TOO_LONG) return undefined;
    throw error;
  }
}

/**
 * The demo person an admin sees when viewing as a role: the first demo account with that
 * role that has a login (for example Alex Parent). Never a real person: the profile must be
 * marked is_demo and have an @messagebird.dev email (see src/lib/demo.ts).
 */
async function demoProfileFor(role: ViewableRole): Promise<Profile | null> {
  const { data } = await adminDb
    .from("profiles")
    .select(PROFILE_FIELDS)
    .eq("role", role)
    .eq("is_demo", true)
    .not("user_id", "is", null)
    .like("email", `%${DEMO_EMAIL_ENDING}`)
    // A trained mentor first, so "View as mentor" shows what mentors normally see (Nov 24)
    .order("training_complete", { ascending: false })
    .order("first_name")
    .limit(1)
    .maybeSingle<Profile>();
  return data ?? null;
}

/** The home page for a login, by its Account ID. No linked profile yet → /account. */
export async function homePathFor(userId: string): Promise<string> {
  const { data } = await adminDb
    .from("profiles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle<{ role: Role }>();
  return data ? HOME[data.role] : "/account";
}

export async function requireRole(role: Role) {
  return requireAnyRole([role]);
}

/** Like requireRole, but lets any of several roles through (e.g. instructors AND admins). */
export async function requireAnyRole(roles: Role[]) {
  const me = await getCurrentProfile();
  if (!me) redirect("/login");
  if (!me.profile) redirect("/account");
  if (!roles.includes(me.profile.role)) redirect(HOME[me.profile.role]);
  return { user: me.user, profile: me.profile };
}

/**
 * For API routes (which answer with data, not pages): the logged-in person's profile
 * if they have one of these roles, otherwise null. The route then answers "not allowed".
 */
export async function profileWithRole(roles: Role[]): Promise<Profile | null> {
  const me = await getCurrentProfile();
  // "View as" is read-only: API routes send and change things, so they're off
  if (me?.viewingAs) return null;
  if (!me?.profile || !roles.includes(me.profile.role)) return null;
  // Not until they've agreed to the community rules
  if (me.realProfile && !rulesAccepted(me.realProfile)) return null;
  return me.profile;
}


/**
 * For server actions that add or change something: the logged-in person's profile, or why
 * they can't change anything (not logged in, or an admin using "View as", which is read-only).
 */
export async function getEditor(): Promise<{ profile: Profile } | { error: string }> {
  const me = await getCurrentProfile();
  if (!me?.profile) return { error: "Please log in again." };
  if (me.viewingAs) return { error: "“View as” is read-only, so nothing can be changed." };
  return { profile: me.profile };
}

/**
 * Mentor clearance (two steps): mentors
 * have no contact with students until an admin ticks both steps on the People page (screening, and
 * the training certificate). false only for a mentor who isn't cleared yet. The database rules do
 * the same (private.mentor_cleared in supabase/policies.sql); this covers the pages that read
 * with the secret key.
 */
export function mentorCleared(profile: Pick<Profile, "role" | "training_complete">): boolean {
  return profile.role !== "mentor" || profile.training_complete;
}

/** What a mentor who isn't cleared yet sees where students would be */
export const TRAINING_NOT_COMPLETE =
  "Your mentor clearance isn't complete yet. Once a staff member confirms it, you'll see your group and the students here.";

