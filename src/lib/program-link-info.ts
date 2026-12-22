import type { Role } from "@/lib/roles";

/**
 * Bright Path Links: the app is the students' community space, and
 * logistics stay in the sign-up system and on the Bright Path site, so the app links to them instead of
 * rebuilding them. Admins set the links on the admin home page; nothing is set for a single student.
 * Shown on Resources, under Bright Path Links (Dec 6: not on home pages, so home stays calm).
 *
 * Each site shows the right view for whoever logs in (Dec 6): students and parents get a login
 * link by email, and staff, facilitators and mentors log in with Google. So the app links to each
 * site's login, not to pages inside it: a student's badges are in the sign-up system once they log in, and the
 * mentor portal is on the Bright Path site once a mentor logs in.
 *
 * Only https:// addresses on example.org or one of its subdomains (the database checks the
 * same), so a link can't send anyone to a look-alike site. No server-only code here (the admin
 * form uses it too).
 */

export const PROGRAM_LINK_KEYS = ["signup", "site", "mentor_apply"] as const;
export type ProgramLinkKey = (typeof PROGRAM_LINK_KEYS)[number];
export type ProgramLinks = Record<ProgramLinkKey, string | null>;

/**
 * The official links, used only if the saved links can't be read (so a database hiccup never hides
 * them). The same as the starting links in add-program-links.sql. An admin clearing a box still
 * hides that link.
 */
export const OFFICIAL_PROGRAM_LINKS: ProgramLinks = {
  signup: "https://signup.example.org",
  site: "https://brightpath.example.org",
  mentor_apply: "https://brightpath.example.org/mentors/apply",
};

/** The longest link the database accepts */
export const PROGRAM_LINK_LIMIT = 300;

type LinkInfo = {
  /** The link's words */
  label: string;
  /** One line under it, for each role that sees the link (what they'll find, and how they log in) */
  about: Partial<Record<Role, string>>;
  /** The admin form's label and hint */
  adminLabel: string;
  adminHint: string;
};

const GOOGLE = "Log in with your Google account.";

export const PROGRAM_LINK_INFO: Record<ProgramLinkKey, LinkInfo> = {
  signup: {
    label: "Log in to the sign-up system",
    about: {
      student: "RSVP, rides and your skill badges. You'll get a login link by email.",
      parent: "RSVP, rides, permission forms and family details. You'll get a login link by email.",
      instructor: GOOGLE,
      mentor: GOOGLE,
      admin: GOOGLE,
    },
    adminLabel: "The sign-up system login",
    adminHint: "Shown to everyone.",
  },
  site: {
    label: "Log in to the Bright Path site",
    about: {
      student: "Dates, sessions and program details.",
      parent: "Dates, sessions and program details.",
      instructor: GOOGLE,
      mentor: `The mentor portal: project briefs and mentor details. ${GOOGLE}`,
      admin: GOOGLE,
    },
    adminLabel: "Bright Path site login",
    adminHint: "Shown to everyone. Mentors reach their portal here.",
  },
  mentor_apply: {
    // Students, parents and facilitators may know people who'd make great mentors (Dec 6), so
    // it's in their list on Resources. Mentors see it as their own "Share the
    // application" line on their home page instead, so it isn't in theirs.
    label: "The mentor application",
    about: {
      student: "Know a college student or professional who'd be a great mentor? Share this with them.",
      parent: "Know a professional or college student who'd be a great mentor? Share this with them.",
      instructor: "Know a professional or college student who'd be a great mentor? Share this with them.",
      admin: "For professionals and college students who'd like to mentor.",
    },
    adminLabel: "Mentor application",
    adminHint: "Shown to students, parents and facilitators. Mentors see it as \"Share the application\" on their home page.",
  },
};

/** A link admins may save: https:// on example.org or a subdomain, with no spaces */
export function isProgramLink(url: string): boolean {
  return url.length <= PROGRAM_LINK_LIMIT && /^https:\/\/([a-z0-9-]+\.)*example\.org(\/\S*)?$/i.test(url);
}

/** The links this role sees, in order, each with its line for this role, leaving out any that aren't set */
export function linksFor(role: Role, links: ProgramLinks): { key: ProgramLinkKey; href: string; about: string }[] {
  return PROGRAM_LINK_KEYS.flatMap((k) => {
    const href = links[k];
    const about = PROGRAM_LINK_INFO[k].about[role];
    return href && about ? [{ key: k, href, about }] : [];
  });
}
