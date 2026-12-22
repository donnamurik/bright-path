/**
 * Confetti when a student ticks something off (Dec 12), in the browser only. Brand colors (no
 * deep red), about two seconds, never blocks a click (canvas-confetti's layer ignores the mouse).
 * Nothing moves for anyone whose device asks for less motion: the page shows its "Nice work!"
 * message instead. A bigger burst when they finish a whole phase.
 * Returns true if confetti fell.
 */
export async function celebrate(big = false): Promise<boolean> {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    const { default: confetti } = await import("canvas-confetti");
    await confetti({
      particleCount: big ? 160 : 70,
      spread: big ? 110 : 70,
      startVelocity: big ? 45 : 35,
      ticks: 180,
      origin: { y: 0.65 },
      colors: ["#4338CA", "#0F766E", "#D97706", "#9D174D", "#7E22CE"],
      disableForReducedMotion: true,
    });
    return true;
  } catch {
    return false; // confetti is a bonus: never let it get in the way
  }
}
