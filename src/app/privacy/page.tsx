import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CircleCheck, Eye, Flag, ShieldCheck, SlidersHorizontal, UserRound, type LucideIcon } from "lucide-react";
import { requireAnyRole } from "@/lib/roles";
import { privacySections, privacySettings, type PrivacySection } from "@/lib/privacy-text";
import { LoadingStatus } from "@/app/loading-status";

export const metadata: Metadata = { title: "Privacy and Safety · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/** Each section's ring color, like the Community Rules' numbered rings (brand palette; tertiary accents stay small) */
const RINGS = ["border-brand", "border-teal", "border-ink", "border-orchid", "border-hotpink"];

const ICONS: Record<PrivacySection["icon"], LucideIcon> = {
  check: CircleCheck,
  eye: Eye,
  user: UserRound,
  flag: Flag,
  shield: ShieldCheck,
};

/**
 * Privacy and Safety: one page, in everyone's account menu, that says
 * plainly how the app keeps people safe, worded for each role, and gathers the settings each
 * person controls (links to where they're changed, not a second copy). Design B (Dec 9),
 * a companion page to the Community Rules: a thin red line, the red-dot label and a big title with
 * "Safety" in red, then a card per topic with a black icon in a colored ring, and the settings in
 * a teal-edged card. The words are in src/lib/privacy-text.ts, a draft until approved.
 */
export default function PrivacyPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <div className="border-t-[6px] border-brand pt-5">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-ink">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
          Bright Path
        </p>
        <h1 className="mt-2 font-display text-4xl font-black leading-tight text-ink sm:text-5xl">
          Privacy and <span className="text-brand">Safety</span>
        </h1>
        <p className="mt-3 text-lg text-ink">How the app keeps everyone safe, and the choices that are yours to make.</p>
      </div>
      <Suspense fallback={<LoadingStatus />}>
        <Privacy />
      </Suspense>
    </main>
  );
}

async function Privacy() {
  // Everyone who is logged in (it's in every role's account menu). "View as" shows the viewed role's words
  const { profile } = await requireAnyRole(["student", "parent", "instructor", "mentor", "admin"]);
  const sections = privacySections(profile.role);
  const settings = privacySettings(profile.role);
  return (
    <>
      <ul className="mt-8 grid gap-5">
        {sections.map((s, i) => {
          const Icon = ICONS[s.icon];
          return (
            <li key={s.id}>
              <section aria-labelledby={`privacy-${s.id}`} className="rounded-lg border border-grey/40 bg-white p-5">
                <h2 id={`privacy-${s.id}`} className="flex items-center gap-3 font-display text-2xl font-black text-ink">
                  <span
                    aria-hidden="true"
                    className={`flex size-10 shrink-0 items-center justify-center rounded-full border-4 bg-white ${RINGS[i % RINGS.length]}`}
                  >
                    <Icon className="size-4 text-ink" strokeWidth={2.5} />
                  </span>
                  {s.title}
                </h2>
                <ul className="mt-3 grid gap-2 pl-1 text-ink">
                  {s.points.map((p) => (
                    <li key={p} className="flex gap-3">
                      <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-ink" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </li>
          );
        })}
      </ul>

      <section aria-labelledby="privacy-settings" className="mt-8 rounded-lg border border-grey/40 border-t-[6px] border-t-teal bg-white p-5">
        <h2 id="privacy-settings" className="flex items-center gap-3 font-display text-2xl font-black text-ink">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal">
            <SlidersHorizontal className="size-5 text-white" strokeWidth={2.5} />
          </span>
          Settings You Control
        </h2>
        <ul className="mt-3 grid gap-3">
          {settings.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className={link + " inline-flex min-h-11 items-center"}>
                {s.label}
              </Link>
              <p className="text-ink">{s.about}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-8 text-ink">
        Questions about privacy or safety? Email the Program Office at{" "}
        <a href="mailto:programs@example.org" className={link}>
          programs@example.org
        </a>
        . See also the{" "}
        <Link href="/rules" className={link}>
          community rules
        </Link>{" "}
        and the{" "}
        <Link href="/promises" className={link}>
          Our Promises
        </Link>
        .
      </p>
    </>
  );
}
