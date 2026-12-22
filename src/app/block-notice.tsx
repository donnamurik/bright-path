import Link from "next/link";

/**
 * The message after a report with a block, or after Unblock. The action comes back
 * to the page with ?done=blocked, unblocked or error.
 */
const MESSAGES: Record<string, string> = {
  blocked:
    "Thank you. A staff member will look at this. You also blocked this student, so you won't see each other's posts, comments and messages. They aren't told.",
  // Says no more than that: if the other student has also blocked them, their posts stay hidden,
  // and the message mustn't give that away (code review)
  unblocked: "Unblocked.",
  error: "Something went wrong, and nothing was changed. Please try again.",
};

export function BlockNotice({ done }: { done: string | undefined }) {
  const message = done ? MESSAGES[done] : undefined;
  if (!message) return null;
  const error = done === "error";
  return (
    <div
      role={error ? "alert" : "status"}
      className={"mt-6 rounded-lg border-2 bg-white p-4 text-ink " + (error ? "border-cranberry" : "border-teal")}
    >
      <p className="font-bold">{message}</p>
      {done === "blocked" && (
        <p className="mt-1 text-sm">
          You can unblock any time in{" "}
          <Link href="/blocked" className="text-ink underline decoration-brand decoration-2 underline-offset-4">
            Blocked
          </Link>
          , in your account menu.
        </p>
      )}
    </div>
  );
}
