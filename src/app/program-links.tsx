import { ExternalLink } from "lucide-react";
import type { Role } from "@/lib/roles";
import { linksFor, PROGRAM_LINK_INFO, type ProgramLinks } from "@/lib/program-link-info";

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Bright Path Links: this role's links to the sign-up system and the Bright Path site, as cards like
 * the other Resources pages (Dec 6: on Resources, not home pages). Each link names the site it
 * opens ("Log in to the sign-up system"), with a line for this role on what's there and how to log in, and
 * opens in a new tab, which screen readers hear.
 */
export function ProgramLinksList({ viewerRole, links }: { viewerRole: Role; links: ProgramLinks }) {
  const items = linksFor(viewerRole, links);
  if (items.length === 0) {
    return <p className="mt-8 text-ink">There are no links here right now. Please check back soon.</p>;
  }
  return (
    <ul className="mt-8 grid gap-4">
      {items.map(({ key, href, about }) => (
        <li key={key} className="rounded-lg border border-grey/40 bg-white p-5">
          <a href={href} target="_blank" rel="noopener noreferrer" className={`${link} inline-flex min-h-11 items-center gap-1.5 text-lg`}>
            {PROGRAM_LINK_INFO[key].label}
            <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <p className="mt-1 text-ink">{about}</p>
        </li>
      ))}
    </ul>
  );
}
