import { calendarFile } from "@/lib/ics";
import { getCurrentProfile } from "@/lib/roles";
import { getSessions } from "@/lib/schedule";
import { isUuid } from "@/lib/text";
import { timedOutThisVisit } from "@/lib/time-limits";

/**
 * "Add to calendar": a calendar file (.ics) with this person's upcoming sessions, or
 * one session (?session=…), or one group's (?group=…, admins' filter). Only sessions this person
 * can see on the Schedule. A one-time download, not a live feed.
 *
 * The links open this address normally (no "download" attribute), so if something goes wrong the
 * person sees a plain message instead of saving it as a broken calendar file (from the code
 * review). Logged out: back to the login page.
 */

/** A short message the browser shows as a page */
function message(text: string, status: number): Response {
  return new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const me = await getCurrentProfile();
  if (!me?.profile) return Response.redirect(new URL("/login", request.url), 303);
  if (!["student", "instructor", "mentor", "admin"].includes(me.profile.role)) {
    return message("Calendar files are for Bright Path students, facilitators, mentors and admins.", 403);
  }
  const params = new URL(request.url).searchParams;
  const session = params.get("session");
  const group = params.get("group");
  if ((session !== null && !isUuid(session)) || (group !== null && !isUuid(group))) {
    return message("That session isn't there. Please go back to the Schedule.", 404);
  }

  let sessions;
  try {
    ({ upcoming: sessions } = await getSessions(me.profile, { sessionId: session ?? undefined, groupId: group ?? undefined, withDays: false }));
  } catch {
    return message(
      timedOutThisVisit()
        ? "This is taking longer than usual. Please go back to the Schedule and try again in a minute."
        : "The calendar file couldn't be made right now. Please go back to the Schedule and try again in a minute.",
      503,
    );
  }
  if (session !== null && sessions.length === 0) return message("That session isn't there. Please go back to the Schedule.", 404);

  return new Response(calendarFile(sessions), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${session !== null ? "bright-path-session" : "bright-path"}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
