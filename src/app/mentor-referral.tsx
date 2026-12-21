const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/*
 * Mentor referral (decided Nov 24). Mentors see it as one line on their home page: they're the
 * people most likely to know other mentors. Since Dec 6 parents and facilitators
 * see it too, in their Bright Path Links on Resources.
 */

/**
 * One line for mentors' home pages: mentors are the people most likely to know other mentors.
 * The application link is set by admins (the official one is
 * brightpath.example.org/mentors/apply). Left out if it isn't set.
 */
export function MentorReferralLine({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <p className="mt-10 text-ink">
      Know another professional or college student who&rsquo;d be a great mentor?{" "}
      <a href={href} target="_blank" rel="noopener noreferrer" className={link}>
        Share the application<span className="sr-only"> (opens in a new tab)</span>
      </a>
      .
    </p>
  );
}
