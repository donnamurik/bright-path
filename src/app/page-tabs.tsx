import Link from "next/link";

/**
 * Tabs across a page (Dec 10: the group page, 3D, and the project page, 4D): plain links
 * (?tab=...), so they work without JavaScript and each tab has its own address. The current one
 * has a red underline and aria-current="page".
 */
export function PageTabs<T extends string>({
  label,
  base,
  tabs,
  current,
}: {
  /** What the tabs are, for screen readers ("Group page sections") */
  label: string;
  /** The page's own address, without ?tab= */
  base: string;
  tabs: { id: T; label: string }[];
  current: T;
}) {
  return (
    <nav aria-label={label} className="mt-6 border-b-2 border-grey/40">
      <ul className="-mb-0.5 flex flex-wrap gap-1">
        {tabs.map((t, n) => (
          <li key={t.id}>
            <Link
              href={n === 0 ? base : `${base}?tab=${t.id}`}
              aria-current={t.id === current ? "page" : undefined}
              scroll={false}
              className={
                "inline-flex min-h-11 items-center border-b-4 px-4 font-bold text-ink " +
                (t.id === current ? "border-brand" : "border-transparent hover:border-grey")
              }
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The ?tab= value, if it's one of these tabs; otherwise the first */
export function pickTab<T extends string>(value: string | undefined, tabs: readonly { id: T }[]): T {
  return (tabs.find((t) => t.id === value) ?? tabs[0]).id;
}
