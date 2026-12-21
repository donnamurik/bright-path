"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, ChevronDown, Eye, LogOut, ScrollText, ShieldCheck, Sparkles, Undo2, UserRound, UserX } from "lucide-react";
import { logout } from "./login/actions";
import { viewAs } from "./view-as-actions";

export type ViewOption = { role: string; label: string };

/**
 * The account button at the top right: it shows your role
 * and name, and opens a small panel with your email and "Log out".
 * Admins also get "View as": parent, student, facilitator or mentor, and
 * "Back to admin view" while viewing as one of them.
 * Students also get "Blocked". Everyone gets "Our Promises" (moved here
 * from the sidebar) and "Community rules", to read
 * them again any time.
 * Closes with Escape (focus goes back to the button) or a click outside.
 */
export type AccountMenuProps = {
  role: string;
  name: string;
  email?: string;
  picture: React.ReactNode; // their avatar or initials
  viewOptions?: ViewOption[]; // only for admins
  viewingAs?: string | null; // the role being viewed, if any
  showBlocked?: boolean; // the "Blocked" link, for students
  /** The panel's id: the header and the sidebar each have their own button */
  panelId: string;
  /** "up": the panel opens above the button (the bottom of the sidebar) */
  placement?: "down" | "up";
  /** Only the picture (the collapsed sidebar); the words stay for screen readers */
  compact?: boolean;
  /** Only the picture on phones, so the header fits on one line */
  compactOnPhones?: boolean;
};

export function AccountMenu({
  role,
  name,
  email,
  viewOptions,
  viewingAs,
  picture,
  showBlocked = false,
  panelId,
  placement = "down",
  compact = false,
  compactOnPhones = false,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    }
    function onClick(e: MouseEvent) {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const item = "flex min-h-11 w-full items-center gap-3 rounded px-3 py-2 text-left font-bold text-ink hover:bg-cream";

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className={
          "flex items-center gap-3 rounded bg-white text-left hover:bg-cream " +
          (placement === "up" ? "w-full px-2 py-2 " : "border border-grey/50 px-3 py-1.5 ") +
          (compact ? "justify-center" : "")
        }
      >
        {picture}
        <span className={compact ? "sr-only" : compactOnPhones ? "sr-only sm:not-sr-only sm:block sm:min-w-0" : "block min-w-0"}>
          <span className="block text-xs font-bold uppercase tracking-[0.14em] text-ink/80">{role}</span>
          <span className="block font-bold text-ink">{name}</span>
        </span>
        {!compact && (
          <ChevronDown
            aria-hidden="true"
            className={"size-4 shrink-0 text-ink/70 " + (placement === "up" ? "ml-auto rotate-180" : "") + (compactOnPhones ? " hidden sm:block" : "")}
          />
        )}
        <span className="sr-only">Account menu</span>
      </button>

      {open && (
        <div
          id={panelId}
          className={
            "absolute z-40 w-64 rounded-lg border border-grey/40 bg-white p-2 shadow-lg " +
            (placement === "up" ? "bottom-full left-0 mb-2" : "right-0 mt-2")
          }
        >
          {email && (
            <p className="border-b border-grey/30 px-3 pb-2 pt-1 text-sm text-ink">
              Logged in as <span className="font-bold">{email}</span>
            </p>
          )}

          <div className="border-b border-grey/30 py-1">
            <Link href="/profile" onClick={() => setOpen(false)} className={item}>
              <UserRound aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
              My profile
            </Link>
            {/* Everyone */}
            <Link href="/settings" onClick={() => setOpen(false)} className={item}>
              <Bell aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
              Notification settings
            </Link>
            {showBlocked && (
              <Link href="/blocked" onClick={() => setOpen(false)} className={item}>
                <UserX aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
                Blocked
              </Link>
            )}
            {/* Everyone: how the app keeps people safe, and their settings */}
            <Link href="/privacy" onClick={() => setOpen(false)} className={item}>
              <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
              Privacy and safety
            </Link>
            <Link href="/promises" onClick={() => setOpen(false)} className={item}>
              <Sparkles aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
              Our Promises
            </Link>
            <Link href="/rules" onClick={() => setOpen(false)} className={item}>
              <ScrollText aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
              Community rules
            </Link>
          </div>

          {viewOptions && viewOptions.length > 0 && (
            <div className="border-b border-grey/30 py-1">
              <p id="view-as-label" className="px-3 pt-1 text-xs font-bold uppercase tracking-[0.14em] text-ink/80">
                View as
              </p>
              <ul aria-labelledby="view-as-label">
                {viewOptions.map((o) => {
                  const current = o.role === viewingAs;
                  return (
                    <li key={o.role}>
                      <form action={viewAs}>
                        <input type="hidden" name="role" value={o.role} />
                        <button type="submit" aria-current={current ? "true" : undefined} className={item}>
                          {current ? (
                            <Check aria-hidden="true" className="size-5 shrink-0 text-brand" />
                          ) : (
                            <Eye aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
                          )}
                          {o.label}
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
              {viewingAs && (
                <form action={viewAs}>
                  <input type="hidden" name="role" value="admin" />
                  <button type="submit" className={item}>
                    <Undo2 aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
                    Back to admin view
                  </button>
                </form>
              )}
            </div>
          )}

          <form action={logout} className="pt-1">
            <button type="submit" className={item}>
              <LogOut aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
