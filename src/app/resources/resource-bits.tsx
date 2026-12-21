import type { Resource } from "@/lib/resources-data";

/** Red buttons need large bold text (white on brand red only passes contrast as large text) */
const callButton = "inline-flex min-h-11 items-center rounded bg-brand px-4 text-xl font-bold text-white hover:bg-ink";
const outlineButton = "inline-flex min-h-11 items-center rounded border-2 border-ink bg-white px-4 font-bold text-ink hover:bg-cream";

/**
 * One organization (Dec 10, option B): its own white card with the category's colored edge, short
 * tags, and clear buttons (red to call, outlined to text or visit). The featured help line has a red
 * outline and "Start here any time".
 */
export function ResourceCard({
  resource: r,
  edge,
  level = 2,
  featured = false,
}: {
  resource: Resource;
  edge: string;
  level?: 2 | 3;
  featured?: boolean;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  const tags = [...(r.tags ?? []), ...(r.programs ?? [])];
  return (
    <article
      aria-labelledby={`r-${r.id}`}
      className={
        "flex h-full flex-col rounded-lg bg-white p-5 text-ink " +
        (featured ? "border-2 border-brand" : `border border-grey/40 border-t-4 ${edge}`)
      }
    >
      {featured && (
        <p className="mb-2 flex items-center gap-2 text-sm font-bold">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
          Start here any time
        </p>
      )}
      <Heading id={`r-${r.id}`} className={"font-display font-black " + (featured ? "text-2xl" : "text-xl")}>
        {r.name}
      </Heading>
      <p className="mt-2">{r.about}</p>
      {tags.length > 0 && (
        <ul aria-label={`About ${r.name}`} className="mt-3 flex flex-wrap gap-2 text-sm">
          {tags.map((t) => (
            <li key={t} className="rounded border border-grey/40 bg-cream px-2.5 py-1 font-bold">
              {t}
            </li>
          ))}
        </ul>
      )}
      {(r.contacts?.length || r.url || r.inApp) && (
        <div className="mt-auto flex flex-wrap gap-3 pt-4">
          {r.contacts?.map((c) => (
            <a key={c.href} href={c.href} className={c.href.startsWith("tel:") ? callButton : outlineButton}>
              {c.label}
            </a>
          ))}
          {r.url && (
            <a href={r.url} target="_blank" rel="noopener noreferrer" className={outlineButton}>
              Visit their website<span className="sr-only"> (opens {r.name}&rsquo;s website in a new tab)</span>
              <span aria-hidden="true">&nbsp;↗</span>
            </a>
          )}
          {r.inApp && (
            <a href={r.inApp.href} className={outlineButton}>
              {r.inApp.label}
            </a>
          )}
        </div>
      )}
      {r.note && <p className="mt-3 text-sm">{r.note}</p>}
    </article>
  );
}
