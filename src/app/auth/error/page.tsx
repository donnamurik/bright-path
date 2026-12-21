import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/app/page-heading";

export const metadata: Metadata = { title: "Link Expired · Bright Path" };

/** Shown when a login or invite link is broken, expired or already used. */
export default function AuthErrorPage() {
  return (
    <main id="main" className="mx-auto max-w-md px-4 py-12">
      <PageHeading
        eyebrow="Log in"
        title="That Link Didn&rsquo;t Work"
        description="It may have expired or already been used. Links in our emails only work once, for a limited time."
      />
      <ul className="mt-6 grid gap-2 text-ink">
        <li>
          <Link href="/login" className="font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
            Send me a new login link
          </Link>
        </li>
        <li>
          Were you invited? Ask your program coordinator to send a new invitation.
        </li>
      </ul>
    </main>
  );
}
