/**
 * The app's two button styles (Dec 14, Buttons option C), in one place so every form
 * matches:
 *  - mainButton: the form's main action. Solid the brand color, white text at 20px bold (white on
 *    red only passes contrast as large text), with an arrow drawn after the words (.btn-main in
 *    globals.css: decoration only, screen readers don't read it).
 *  - linkButton: everything else (Emojis, Add a phase, Keep it, Report, Log out...): bold words
 *    with a red underline, like the app's links.
 */
export const mainButton =
  "btn-main inline-flex min-h-11 items-center gap-2 rounded bg-brand px-5 py-2 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60";

export const linkButton =
  "inline-flex min-h-11 items-center gap-1.5 font-bold text-ink underline decoration-brand decoration-2 underline-offset-4 hover:decoration-ink disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Removing someone from a group (Take Off, Take Out and their "Yes", Dec 18): cream inside
 * with a full the brand color border and black text. Quieter than the red main button, so a removal
 * doesn't look like the page's main action. Not a light or tinted red: the brand uses red at 100% only.
 */
export const removeButton =
  "inline-flex min-h-11 items-center gap-1.5 rounded border-2 border-brand bg-cream px-4 py-1.5 font-bold text-ink hover:bg-white disabled:cursor-not-allowed disabled:opacity-50";
