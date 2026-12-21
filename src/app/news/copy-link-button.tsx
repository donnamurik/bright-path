"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

/**
 * "Copy link" for a News post (NN/g: teens share by pasting links into any app).
 * The link goes straight to the post on the News page. "Link copied" is announced to
 * screen readers.
 */
export function CopyLinkButton({ postId, title }: { postId: string; title: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    const url = `${window.location.origin}/news#post-${postId}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    window.setTimeout(() => setStatus("idle"), 3000);
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 items-center gap-2 rounded border border-grey/60 px-4 font-bold text-ink hover:bg-cream"
      >
        {status === "copied" ? (
          <Check aria-hidden="true" className="size-5 text-teal" />
        ) : (
          <Link2 aria-hidden="true" className="size-5 text-ink/70" />
        )}
        {status === "copied" ? "Link copied" : "Copy link"}
        <span className="sr-only">: {title}</span>
      </button>
      <span role="status" className="sr-only">
        {status === "copied" ? "Link copied" : status === "failed" ? "Couldn't copy the link" : ""}
      </span>
    </>
  );
}
