/**
 * The top of every page:
 *   ● SHORT LABEL        (brand "dot eyebrow": red dot, small spaced capitals)
 *   Big Bold Heading
 *   One line about the page.
 * The label text is dark, not red: small red text doesn't pass color contrast.
 * The dot can be one of the small brand accents (color pass); red is the default.
 */
const DOTS = { brand: "bg-brand", magenta: "bg-magenta", hotpink: "bg-hotpink", orchid: "bg-orchid" } as const;

export function PageHeading({
  eyebrow,
  title,
  description,
  dot = "brand",
}: {
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  dot?: keyof typeof DOTS;
}) {
  return (
    <div>
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-ink">
        <span aria-hidden="true" className={`size-2 rounded-full ${DOTS[dot]}`} />
        {eyebrow}
      </p>
      <h1 className="mt-2 font-display text-4xl font-black text-ink">{title}</h1>
      {description && <p className="mt-2 text-ink">{description}</p>}
    </div>
  );
}
