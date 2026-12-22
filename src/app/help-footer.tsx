import Link from "next/link";
import { getCurrentProfileOrHide, type Role } from "@/lib/roles";
import { rulesAccepted } from "@/lib/community-rules-text";
import { MISSION } from "./mission";

/**
 * "Who to contact" at the bottom of every page (NN/g guideline #15),
 * worded for each role. Messages has the group chats and "Contact the Program Office"
 * (an email to the official address, Nov 25). No private adult-to-student messages, so
 * nothing here promises one (Settled Plan; mentor contact rule).
 */
const CONTACT: Record<Role, { href: string; label: string }> = {
  student: { href: "/messages", label: "Ask in your group chat, or contact the Program Office" },
  parent: { href: "/messages", label: "Contact the Program Office" },
  instructor: { href: "/messages", label: "Contact the Program Office" },
  mentor: { href: "/messages", label: "Contact the Program Office" },
  admin: { href: "/messages", label: "Contact the Program Office" },
};

/**
 * An email to the Program Office: for logged-out visitors (the welcome page, logging in), someone
 * whose login lookup was too slow, a login without a profile yet, and someone still on the welcome
 * steps (the app's pages send them back to them, so a /messages link would go nowhere)
 */
const VISITOR_CONTACT = { href: "mailto:programs@example.org", label: "Contact the Program Office" };

export async function HelpFooter() {
  const me = await getCurrentProfileOrHide();
  // The same footer everywhere (Dec 12), with the email link unless they're fully in the app
  const inApp = me?.profile && (!me.realProfile || rulesAccepted(me.realProfile));
  const contact = inApp && me?.profile ? CONTACT[me.profile.role] : VISITOR_CONTACT;

  // White with a red line on top and a red dot, the mission in italics (footer B: lighter
  // than the old black band, and matching the page headings' red dot)
  return (
    <footer className="mt-12 border-t-4 border-brand bg-white px-4 py-5 text-ink">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="flex flex-wrap items-center gap-x-2">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
          <span className="font-bold">Example Youth Organization</span>
          <span aria-hidden="true"> · </span>
          <span className="font-display font-bold italic">{MISSION}</span>
        </p>
        <p>
          Questions?{" "}
          {contact.href.startsWith("mailto:") ? (
            <a href={contact.href} className="inline-block py-2.5 font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
              {contact.label}
            </a>
          ) : (
            <Link href={contact.href} className="inline-block py-2.5 font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
              {contact.label}
            </Link>
          )}
        </p>
      </div>
    </footer>
  );
}
