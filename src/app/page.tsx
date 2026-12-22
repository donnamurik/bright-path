import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentProfile, HOME } from "@/lib/roles";
import { demoLoginsOn, listDemoAccounts } from "@/lib/demo";
import { MISSION } from "@/app/mission";
import { Wordmark } from "@/app/wordmark";
import { DemoLoginForm, GoogleSignIn, LoginForm } from "@/app/login/login-form";
import { throwIfTimedOut } from "@/lib/time-limits";

/**
 * The home page "/" (Landing C): logged-in people go straight
 * to their own page; everyone else sees the big two-tone "Bright Path" with the mission, the login
 * card beside it (email link; staff sign in with Google), then "What You'll Find Inside" for each
 * role. No program statistics here (the cluster count is staff-only, Bright Path site).
 */
const ROLES = [
  { label: "Students", title: "Your Bright Path Space", text: "Group chat, Community, your badges and My Path.", edge: "border-t-teal" },
  { label: "Families", title: "Stay in the Loop", text: "News, your child's Saturdays and messages from staff.", edge: "border-t-saffron" },
  { label: "Mentors", title: "Your Group", text: "Your group's chat and plan, once your clearance is done.", edge: "border-t-brand" },
  // Black, not the deep red (Dec 12: the deep red is only for error messages)
  { label: "Staff", title: "Run Bright Path", text: "Groups, News, Review and the people in Bright Path.", edge: "border-t-ink" },
] as const;

export default function Home() {
  return (
    <>
      <Suspense fallback={null}>
        <SendLoggedInPeopleHome />
      </Suspense>
      <main id="main">
        <section className="bg-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-[1fr_400px] md:py-16">
            <div>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-ink">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
                Example Youth Organization
              </p>
              <h1 className="mt-3">
                <Wordmark className="text-6xl leading-none md:text-7xl" />
              </h1>
              <p className="mt-5 max-w-xl text-xl text-ink">
                Your groups, your mentors, your badges and your Bright Path community, all in one place.
              </p>
              <figure className="mt-4">
                <blockquote>
                  <p className="font-display text-xl font-bold italic text-ink">{MISSION}</p>
                </blockquote>
                <figcaption className="sr-only">Our mission</figcaption>
              </figure>
            </div>

            <section
              aria-labelledby="login-heading"
              className="rounded-lg border border-grey/40 border-t-[6px] border-t-brand bg-white p-6"
            >
              <h2 id="login-heading" className="font-display text-3xl font-black text-ink">
                Log In
              </h2>
              {/* The forms read the address bar (an expired link, Google sign-in), so they wait in Suspense */}
              <Suspense fallback={null}>
                <LoginForm />
                <p className="mt-4 text-center text-sm text-ink/80">
                  Accounts are created by invitation only. If you need access, ask your program coordinator.
                </p>
                <GoogleSignIn />
              </Suspense>
              {/* PROTOTYPE ONLY: pick a demo account right here (Dec 1), not on a second page */}
              {demoLoginsOn() && (
                <Suspense fallback={null}>
                  <DemoPicker />
                </Suspense>
              )}
            </section>
          </div>
        </section>

        <section aria-labelledby="inside-heading" className="mx-auto max-w-6xl px-4 py-10">
          <h2 id="inside-heading" className="font-display text-2xl font-black text-ink">
            What You&rsquo;ll Find Inside
          </h2>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((r) => (
              <li key={r.label} className={`rounded-lg border border-grey/40 border-t-[6px] ${r.edge} bg-white p-5`}>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink">{r.label}</p>
                <h3 className="mt-2 font-display text-xl font-black text-ink">{r.title}</h3>
                <p className="mt-2 text-ink">{r.text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      {/* The footer is the one on every page (src/app/help-footer.tsx, Dec 12) */}
    </>
  );
}

/** The demo accounts, in a dashed box at the bottom of the login card. Nothing if there are none. */
async function DemoPicker() {
  const accounts = await listDemoAccounts();
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not a missing box
  if (accounts.length === 0) return null;
  return (
    <section aria-labelledby="demo-heading" className="mt-6 rounded-lg border-2 border-dashed border-teal bg-cream p-4">
      <h3 id="demo-heading" className="font-display text-lg font-black text-ink">
        Trying Out the Prototype?
      </h3>
      <p className="mt-1 text-sm text-ink">Demo accounts are made-up people. No email is sent.</p>
      <DemoLoginForm accounts={accounts} dark />
    </section>
  );
}

async function SendLoggedInPeopleHome() {
  const me = await getCurrentProfile();
  if (me) redirect(me.profile ? HOME[me.profile.role] : "/account");
  return null;
}
