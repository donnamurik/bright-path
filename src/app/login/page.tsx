import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homePathFor } from "@/lib/roles";
import { demoLoginsOn, listDemoAccounts } from "@/lib/demo";
import { BrandMark } from "../brand-mark";
import { Mission } from "../mission";
import { DemoLoginForm, GoogleSignIn, LoginForm } from "./login-form";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "Log In · Bright Path" };

/**
 * The /login page: a card in the middle of the page, with no header or menu. If you're already logged in, it sends you
 * to your own home page instead.
 */
export default function LoginPage() {
  return (
    <main
      id="main"
      className="flex min-h-screen flex-col items-center justify-center gap-6 bg-cream px-4 py-12"
    >
      <div className="w-full max-w-sm rounded-lg border border-grey/40 bg-white p-6">
        <BrandMark size={96} />
        <Mission className="mt-4" hideCaption />
        <h1 className="mt-6 font-display text-3xl font-black text-ink">Log In</h1>

        <Suspense fallback={null}>
          <LoginOrRedirect />
        </Suspense>
      </div>

      {demoLoginsOn() && (
        <Suspense fallback={null}>
          <DemoLogins />
        </Suspense>
      )}
    </main>
  );
}

/** Reads the login cookie: already logged in → their home page, otherwise show the form. */
async function LoginOrRedirect() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  throwIfTimedOut(); // a slow login check isn't "logged out"

  if (user) redirect(await homePathFor(user.id));

  return (
    <>
      <LoginForm />
      {/* For students, families and mentors, so it sits with the email link, not the staff button (Nov 28) */}
      <p className="mt-4 text-center text-sm text-ink/80">
        Accounts are created by invitation only. If you need access, ask your program coordinator.
      </p>
      <GoogleSignIn />
    </>
  );
}

/** PROTOTYPE ONLY: only shown when DEMO_LOGINS=on. Remove before real use. */
async function DemoLogins() {
  const accounts = await listDemoAccounts();
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content
  if (accounts.length === 0) return null;

  return (
    <section
      aria-labelledby="demo-heading"
      className="w-full max-w-sm rounded-lg border border-grey/40 bg-white p-6"
    >
      <h2 id="demo-heading" className="font-display text-xl font-black text-ink">
        Log In as a Demo Account
      </h2>
      <p className="mt-2 text-sm text-ink">
        For trying out the prototype. Demo accounts are fake people, and no email is sent.
      </p>
      <DemoLoginForm accounts={accounts} />
    </section>
  );
}
