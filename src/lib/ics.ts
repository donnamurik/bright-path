import { SESSION_KINDS } from "@/lib/group-limits";
import type { ScheduleItem } from "@/lib/schedule";

/**
 * "Add to calendar": sessions as a standard calendar file (iCalendar, .ics), which
 * Google Calendar, Apple Calendar and Outlook all open. It's downloaded once: not a live feed,
 * so nothing about a schedule is shared outside the app. No server-only code here, so the
 * unit tests can check it.
 */

/** Text inside a calendar line: backslashes, commas, semicolons and line breaks are escaped */
function escape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

/** "20261128T150000Z": a time in UTC, as calendar files write it */
function utc(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Calendar lines can be at most 75 bytes: longer ones continue on the next line, after a space */
function fold(line: string): string {
  const bytes = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let size = 0; // bytes in `current`, counted as we go (each character is measured once)
  for (const char of line) {
    const limit = out.length === 0 ? 75 : 74; // continued lines start with a space
    const charSize = bytes.encode(char).length;
    if (size + charSize > limit) {
      out.push(current);
      current = char;
      size = charSize;
    } else {
      current += char;
      size += charSize;
    }
  }
  out.push(current);
  return out.join("\r\n ");
}

/** One calendar file with these sessions. now: when it was made (for the DTSTAMP line). */
export function calendarFile(sessions: ScheduleItem[], now: Date = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Example Youth Organization//Bright Path//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  for (const s of sessions) {
    const kind = SESSION_KINDS.find((k) => k.kind === s.kind)!.label;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@brightpath.example.org`,
      `DTSTAMP:${utc(now.toISOString())}`,
      `DTSTART:${utc(s.startsAt)}`,
      `DTEND:${utc(s.endsAt)}`,
      `SUMMARY:${escape(`Bright Path: ${s.groupName} (${kind})`)}`,
      ...(s.location ? [`LOCATION:${escape(s.location)}`] : []),
      ...(s.notes ? [`DESCRIPTION:${escape(`This week: ${s.notes}`)}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
