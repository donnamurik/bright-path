import { Fragment } from "react";

/**
 * A group's plan for the season, written as simple text:
 *   # A heading          ## A smaller heading
 *   - A bullet point     (a line starting with "- " or "* ")
 *   A blank line starts a new paragraph. Web addresses (https://…) become links.
 * Shown as plain text pieces only (never as HTML), so nothing typed can run as code.
 * Headings start at level 3, under the page's "Plan" section heading (level 2).
 */
export function PlanText({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  let paragraph: string[] = [];

  const flushBullets = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="mt-2 list-disc space-y-1 pl-6">
        {bullets.map((b, i) => (
          <li key={i}>
            <Linked text={b} />
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push(
      <p key={`p-${blocks.length}`} className="mt-2">
        <Linked text={paragraph.join(" ")} />
      </p>,
    );
    paragraph = [];
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = /^(#{1,2})\s+(.+)$/.exec(line);
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    if (heading) {
      flushBullets();
      flushParagraph();
      const Tag = heading[1].length === 1 ? "h3" : "h4";
      blocks.push(
        <Tag key={`h-${blocks.length}`} className={(Tag === "h3" ? "mt-5 text-lg" : "mt-4") + " font-bold text-ink"}>
          {heading[2]}
        </Tag>,
      );
    } else if (bullet) {
      flushParagraph();
      bullets.push(bullet[1]);
    } else if (line === "") {
      flushBullets();
      flushParagraph();
    } else {
      flushBullets();
      paragraph.push(line);
    }
  }
  flushBullets();
  flushParagraph();

  return <div className="text-ink">{blocks}</div>;
}

const URL_PATTERN = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/g;

/** Text with its web addresses turned into links (http and https only) */
function Linked({ text }: { text: string }) {
  const parts = text.split(URL_PATTERN);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-ink underline decoration-brand decoration-2 underline-offset-4"
          >
            {part}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
