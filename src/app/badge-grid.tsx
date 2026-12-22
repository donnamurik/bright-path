import Image from "next/image";
import { badgeDate, type Badge } from "@/lib/badge-art";

/**
 * Skill badges as a grid of the real buttons. Each badge's name and date are written
 * out as text (the button's own lettering is decorative), so the grid works with screen readers
 * and doesn't rely on the picture. Badges not earned yet are faded, with their date; no points,
 * streaks or "missed" wording (Settled Plan). withLinks: "See it on the sign-up system" on earned badges
 * (their own My Path).
 */
export function BadgeGrid({ badges, label, withLinks = false }: { badges: Badge[]; label: string; withLinks?: boolean }) {
  return (
    <ul aria-label={label} className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
      {badges.map((b) => (
        <li key={b.day} className="flex flex-col items-center text-center">
          <BadgePicture badge={b} />
          <p className="mt-2 font-bold text-ink">{b.skill}</p>
          <p className="text-sm text-ink">
            {b.earned ? `Earned ${badgeDate(b.day)}` : b.upcoming ? `Coming ${badgeDate(b.day)}` : badgeDate(b.day)}
          </p>
          {withLinks && b.earned?.verifyUrl && (
            <a
              href={b.earned.verifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex min-h-11 items-center text-sm text-ink underline decoration-brand decoration-2 underline-offset-4"
            >
              See it on the sign-up system<span className="sr-only"> ({b.skill} badge, opens in a new tab)</span>
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function BadgePicture({ badge }: { badge: Badge }) {
  const faded = badge.earned ? "" : " opacity-40";
  if (!badge.image) {
    // A skill without a button: its name in a plain circle (lemon only on black, brand rule)
    return (
      <span
        aria-hidden="true"
        className={`flex size-24 items-center justify-center rounded-full bg-ink p-3 text-xs font-black uppercase text-lemon${faded}`}
      >
        {badge.skill}
      </span>
    );
  }
  return <Image src={badge.image} alt="" width={96} height={96} className={`size-24 rounded-full${faded}`} />;
}
