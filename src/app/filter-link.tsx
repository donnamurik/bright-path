import Link from "next/link";

/**
 * One filter button (News, Community). Plain links, so filters work without JavaScript.
 * The current one has a red bar along its bottom edge (color pass 2), like the tab bar.
 * News (Dec 2): each kind passes its own bar (a whole shadow class) and a colored dot, so the
 * selected filter matches its tag. The words stay black and the selected one has a thick black
 * outline, so it never relies on color alone (a saffron bar alone is too pale on white).
 */
export function FilterLink({
  label,
  href,
  current,
  bar = "shadow-[inset_0_-4px_0_var(--color-brand)]",
  dot,
}: {
  label: string;
  href: string;
  current: boolean;
  bar?: string;
  dot?: string;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={current ? "page" : undefined}
        className={
          "inline-flex min-h-11 items-center gap-2 rounded border px-4 font-bold " +
          (current ? `border-ink bg-white text-ink ring-1 ring-ink ${bar}` : "border-grey/60 bg-white text-ink hover:bg-cream")
        }
      >
        {dot && <span aria-hidden="true" className={"size-2.5 rounded-full " + dot} />}
        {label}
      </Link>
    </li>
  );
}
