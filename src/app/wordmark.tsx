/**
 * "Bright Path" in two tones, black and the brand color, in the display font.
 * The brand color is only used for large text (24px and up, bold), where it passes color contrast.
 */
export function Wordmark({ className = "text-2xl" }: { className?: string }) {
  return (
    <span className={`font-display font-black text-ink ${className}`}>
      Bright <span className="text-brand">Path</span>
    </span>
  );
}
