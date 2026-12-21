import type { Metadata } from "next";
import { Suspense } from "react";
import { PROMISES_INTRO } from "@/lib/community-rules-text";
import { requireAnyRole } from "@/lib/roles";
import { LoadingStatus } from "@/app/loading-status";
import { PromiseList } from "./promise-list";

export const metadata: Metadata = { title: "Our Promises · Bright Path" };

/**
 * Our Promises: its own page, in everyone's account menu. A black header block (the page's one
 * bold block, lemon only on black), then a large card per promise with an icon in its own brand
 * color. The same promises are step 1 of the first-login welcome (/welcome).
 */
export default function PromisesPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <div className="rounded-lg bg-ink p-6 text-white sm:p-8">
        <p className="text-sm font-bold text-lemon">Bright Path</p>
        <h1 className="mt-2 font-display text-4xl font-black leading-tight sm:text-5xl">Our Promises</h1>
        <p className="mt-3 text-lg">{PROMISES_INTRO}</p>
      </div>
      <Suspense fallback={<LoadingStatus />}>
        <Promises />
      </Suspense>
    </main>
  );
}

async function Promises() {
  // Everyone who is logged in (it's in every role's account menu)
  await requireAnyRole(["student", "parent", "instructor", "mentor", "admin"]);
  return <PromiseList variant="full" />;
}
