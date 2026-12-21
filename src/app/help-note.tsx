import { Info } from "lucide-react";

/**
 * A help note (Dec 14, Help text option B): 16px text in a soft cream box with a teal info
 * icon, for the notes under forms and chats. Field hints inside labels stay plain, at 16px.
 */
export function HelpNote({ children, id, className = "" }: { children: React.ReactNode; id?: string; className?: string }) {
  return (
    <p id={id} className={`flex items-start gap-2 rounded-lg border border-grey/30 bg-cream p-3 text-base text-ink ${className}`}>
      <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-teal" />
      <span>{children}</span>
    </p>
  );
}
