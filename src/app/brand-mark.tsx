/**
 * The Bright Path mark: an indigo rounded square with a white "BP".
 * size: 40 in the sidebar, 48 in the header, 96 on the login card.
 * Its accessible name is "Bright Path". Next to the Wordmark (which already says the name)
 * it's passed `decorative`, so screen readers don't hear the name twice.
 */
export function BrandMark({ size = 48, decorative = false }: { size?: 40 | 48 | 96; decorative?: boolean }) {
  const box = size === 96 ? "size-24 rounded-2xl text-4xl" : size === 40 ? "size-10 rounded-lg text-base" : "size-12 rounded-lg text-lg";
  const a11y = decorative ? { "aria-hidden": true as const } : { role: "img", "aria-label": "Bright Path" };
  return (
    <span {...a11y} className={`inline-flex shrink-0 items-center justify-center bg-brand font-display font-black text-white ${box}`}>
      <span aria-hidden="true">BP</span>
    </span>
  );
}
