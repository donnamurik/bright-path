/** "facilitator" → "Facilitator" */
export function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Text from a form box, cleaned up: browsers send each line break as two characters
 * (carriage return + line feed) but count it as one in the box, so it's saved as one,
 * the same as the box shows. Spaces at the start and end are removed.
 */
export function cleanText(value: FormDataEntryValue | null | undefined): string {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Is this a database id? (So a mistyped link or form value can't cause a database error.) */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/**
 * Text with any email address or phone number replaced by "[contact]", for messages shown to
 * people who shouldn't see contact details, such as a send error from Bird shown to a
 * facilitator (decided Nov 23: names only; admins see the full error in the Message Log).
 */
export function hideContacts(text: string | null): string | null {
  if (text === null) return null;
  return text
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi, "[contact]")
    // A phone number: 10 or more digits, with spaces, dots, dashes or brackets (not a date)
    .replace(/\+?\d[\d\s().-]{8,}\d/g, (m) => (m.replace(/\D/g, "").length >= 10 ? "[contact]" : m));
}
