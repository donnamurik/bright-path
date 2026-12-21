/**
 * A session's date as a tile (the Bright Path site's look): "Sat / 9 / Jan" in Eastern time.
 * Cream with bold black words and a big red number: never small white text on red, which doesn't
 * pass color contrast (Nov 30 design rule). Screen readers hear the full date ("Saturday, January 9").
 */
const LOCAL_TZ = "America/New_York";

export function DateTile({ iso, size = "md" }: { iso: string; size?: "sm" | "md" }) {
  const date = new Date(iso);
  const part = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: LOCAL_TZ, ...opts }).format(date);
  const full = part({ weekday: "long", month: "long", day: "numeric" });
  return (
    <time
      dateTime={iso}
      className={
        "flex shrink-0 flex-col items-center self-start rounded-lg border border-grey/40 bg-cream py-2 text-ink " +
        (size === "sm" ? "w-16" : "w-20")
      }
    >
      <span className="sr-only">{full}</span>
      <span aria-hidden="true" className="text-xs font-bold">{part({ weekday: "short" })}</span>
      <span aria-hidden="true" className={"font-display font-black leading-none text-brand " + (size === "sm" ? "text-3xl" : "text-4xl")}>
        {part({ day: "numeric" })}
      </span>
      <span aria-hidden="true" className="text-xs font-bold">{part({ month: "short" })}</span>
    </time>
  );
}
