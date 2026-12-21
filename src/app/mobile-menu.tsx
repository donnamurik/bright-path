"use client";

import { useRef } from "react";
import { LogOut, Menu as MenuIcon, X } from "lucide-react";
import { logout } from "./login/actions";
import type { NavItem } from "@/lib/nav";
import { NavLinks } from "./nav-links";

/**
 * Phones only: the ☰ button and the menu that slides in from the left.
 * Uses the browser's built-in <dialog>, which handles the accessibility for us:
 *  - keyboard focus moves into the menu and can't wander "behind" it
 *  - Escape closes it, and focus returns to the ☰ button
 * It also closes when you pick a link, press ✕, or tap the dark background.
 */
export function MobileMenu({ items, email }: { items: NavItem[]; email?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        aria-controls="mobile-menu"
        className="flex size-11 items-center justify-center rounded border border-grey/50 text-ink hover:bg-cream"
      >
        <MenuIcon aria-hidden="true" className="size-5" />
        <span className="sr-only">Menu</span>
      </button>
      {/* The background tap is a mouse/touch extra; keyboard users have Escape and ✕. */} 
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */}
      <dialog
        id="mobile-menu"
        ref={dialog}
        aria-label="Menu"
        // A tap on the dark background (outside the panel) closes the menu
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
        className="m-0 h-full max-h-none w-72 max-w-[85vw] bg-white p-0 backdrop:bg-ink/50"
      >
        <div className="flex h-full flex-col p-4">
          <div className="mb-4 flex items-center justify-between">
            <span className="font-display text-xl font-black text-brand">Menu</span>
            <button
              type="button"
              onClick={close}
              className="flex size-11 items-center justify-center rounded text-ink hover:bg-cream"
            >
              <X aria-hidden="true" className="size-5" />
              <span className="sr-only">Close menu</span>
            </button>
          </div>
          <nav aria-label="Main">
            <NavLinks items={items} onNavigate={close} />
          </nav>
          {/* Log out is easy to find on phones too (NN/g guideline #13) */}
          <div className="mt-auto border-t border-grey/30 pt-4">
            {email && (
              <p className="text-sm text-ink">
                Logged in as <span className="font-bold">{email}</span>
              </p>
            )}
            <form action={logout} className="mt-2">
              <button
                type="submit"
                className="flex min-h-11 w-full items-center gap-3 rounded px-3 py-2 font-bold text-ink hover:bg-cream"
              >
                <LogOut aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
                Log out
              </button>
            </form>
          </div>
        </div>
      </dialog>
    </div>
  );
}
