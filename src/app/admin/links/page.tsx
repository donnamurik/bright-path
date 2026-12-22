import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentProfile, requireRole } from "@/lib/roles";
import { getProgramChatLinks } from "@/lib/group-links";
import { getProgramLinks } from "@/lib/program-links";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { throwIfTimedOut } from "@/lib/time-limits";
import { ProgramChatLinksForm } from "../chat-links-form";
import { ProgramLinksForm } from "../program-links-form";

export const metadata: Metadata = { title: "Links · Admin · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * The program's links, for admins (moved here from the admin home on Dec 8, when the home became
 * tool tiles): the Slack and WhatsApp links and the Bright Path Links.
 * Not in "View as" (read only).
 */
export default function AdminLinksPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <AdminLinks />
      </Suspense>
    </main>
  );
}

async function AdminLinks() {
  const { profile } = await requireRole("admin");
  const [chat, programLinks, me] = await Promise.all([getProgramChatLinks(profile), getProgramLinks(), getCurrentProfile()]);
  throwIfTimedOut();
  return (
    <>
      <p>
        <Link href="/admin" className={link + " inline-flex min-h-11 items-center"}>
          Admin home
        </Link>
      </p>
      <div className="mt-2">
        <PageHeading eyebrow="Admin" title="Links" description="The program's Slack and WhatsApp, and the Bright Path Links on Resources." />
      </div>
      {me?.viewingAs ? (
        <p className="mt-8 text-ink">&ldquo;View as&rdquo; is read-only. Go back to your own view to change links.</p>
      ) : (
        <>
          <section aria-labelledby="program-chat-links-heading" className="mt-8">
            <h2 id="program-chat-links-heading" className="font-display text-2xl font-black text-ink">
              Program Chat Links
            </h2>
            <p className="mt-2 text-ink">
              Students see these on their home page and in Messages. Each group&rsquo;s own Slack channel is set on that
              group&rsquo;s Edit page. Only organization-run channels that Bright Path staff can see.
            </p>
            <ProgramChatLinksForm slack={chat.slack ?? ""} whatsapp={chat.whatsapp ?? ""} />
          </section>
          <section aria-labelledby="bright-path-links-admin-heading" className="mt-10">
            <h2 id="bright-path-links-admin-heading" className="font-display text-2xl font-black text-ink">
              Bright Path Links
            </h2>
            <p className="mt-2 text-ink">
              Everyone sees their links on Resources, under Bright Path Links. Only example.org addresses. An empty box
              hides that link.
            </p>
            <ProgramLinksForm links={programLinks} />
          </section>
        </>
      )}
    </>
  );
}
