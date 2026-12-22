import { PORTFOLIO, type PortfolioItem } from "@/lib/my-path-data";
import type { Tier } from "@/lib/roles";

/**
 * A student's portfolio checklist for their tier (both tiers' pieces if an admin hasn't set their tier
 * yet), and how many are done. Shared by My Path and their home page, so both always
 * show the same count. No server-only code here.
 */
export function portfolioProgress(
  tier: Tier | null,
  items: Map<string, { done: boolean }>,
): { list: PortfolioItem[]; done: number; total: number } {
  const tiers = tier ? [tier] : (["9-10", "11-12"] as const);
  const list = [...new Map(tiers.flatMap((t) => PORTFOLIO[t]).map((i) => [i.key, i])).values()];
  const done = list.filter((i) => items.get(i.key)?.done).length;
  return { list, done, total: list.length };
}

/** "2 of 9 portfolio pieces done. Keep going!", or a friendly start when none are done */
export function portfolioLine(done: number, total: number): string {
  if (done === 0) return `Your portfolio has ${total} pieces this year. Start with the first one!`;
  if (done === total) return `All ${total} portfolio pieces done. Amazing work!`;
  return `${done} of ${total} portfolio pieces done. Keep going!`;
}
