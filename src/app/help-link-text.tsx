import Link from "next/link";
import { RESOURCES_PHRASE } from "@/lib/help-text";

/**
 * A message from a form (an error or a "saved" note), with "the Resources page" as a link when
 * it's there (Dec 11): the safety message a student sees after writing something worrying
 * points them to the Resources page, so the help is one tap away.
 */
export function HelpLinkText({ text }: { text: string }) {
  const at = text.indexOf(RESOURCES_PHRASE);
  if (at === -1) return text;
  return (
    <>
      {text.slice(0, at)}
      <Link href="/resources" className="text-ink underline decoration-brand decoration-2 underline-offset-4">
        {RESOURCES_PHRASE}
      </Link>
      {text.slice(at + RESOURCES_PHRASE.length)}
    </>
  );
}
