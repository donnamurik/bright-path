import { CAREER_FIELDS } from "@/lib/profile-fields";

/**
 * Bright Path projects: the field tags and length limits, shared by the server and the
 * edit form in the browser. No server-only code here. (The database has the same limits:
 * supabase/add-projects.sql.)
 */

/** A project's field tag: the sign-up system career fields, without "Not sure yet" */
export const PROJECT_FIELDS = CAREER_FIELDS.filter((f) => f.value !== "not_sure");

export type ProjectField = (typeof PROJECT_FIELDS)[number]["value"];

export function isProjectField(value: unknown): value is ProjectField {
  return PROJECT_FIELDS.some((f) => f.value === value);
}

export function projectFieldLabel(value: string): string {
  return PROJECT_FIELDS.find((f) => f.value === value)?.label ?? value;
}

export const TITLE_LIMIT = 100;
export const DESCRIPTION_LIMIT = 2000;
export const STEP_LIMIT = 200;
export const MAX_STEPS = 20;
export const FEEDBACK_LIMIT = 1000;
/** The group's shared notes */
export const NOTES_LIMIT = 10_000;

/** Progress, said positively (NN/g teen guideline #25) */
export function progressText(done: number, total: number): string {
  if (total === 0) return "The steps are coming soon.";
  if (done === 0) return `Ready to start: ${total} ${total === 1 ? "step" : "steps"} to go.`;
  if (done === total) return `All ${total} ${total === 1 ? "step" : "steps"} done. Great work!`;
  return `${done} of ${total} steps done. Keep going!`;
}

/**
 * A team's deliverable type (Dec 17, the Capstone Challenge briefs): Build (a working thing),
 * Pitch (an idea with a plan and a budget) or Present (findings and a recommendation)
 */
export const DELIVERABLES = [
  { value: "build", label: "Build", about: "A working thing: a web app, a clickable prototype or a finished episode" },
  { value: "pitch", label: "Pitch", about: "An idea with a plan and a budget: an event, a workshop, a campaign or a program" },
  { value: "present", label: "Present", about: "Findings and a recommendation backed by evidence: survey results, research or a guide" },
] as const;
export type Deliverable = (typeof DELIVERABLES)[number]["value"];
export function isDeliverable(v: unknown): v is Deliverable {
  return DELIVERABLES.some((d) => d.value === v);
}
export function deliverableLabel(v: Deliverable): string {
  return DELIVERABLES.find((d) => d.value === v)!.label;
}
export const CLIENT_LIMIT = 80;

/**
 * Team roles (the Capstone Challenge's Project Manager, Researcher, Builder and
 * Client Lead): each student on a project team can have one (admins set it; a role can repeat in a
 * bigger team), and a project step can be for one role, written "Builder: Make the first version".
 */
export const TEAM_ROLES = [
  { value: "project_manager", label: "Project Manager" },
  { value: "researcher", label: "Researcher" },
  { value: "builder", label: "Builder" },
  { value: "client_lead", label: "Client Lead" },
] as const;
export type TeamRole = (typeof TEAM_ROLES)[number]["value"];
export function isTeamRole(v: unknown): v is TeamRole {
  return TEAM_ROLES.some((r) => r.value === v);
}
export function teamRoleLabel(v: TeamRole): string {
  return TEAM_ROLES.find((r) => r.value === v)!.label;
}
/** A step line's role, from "Builder: Make the first version" (no role: the whole team) */
export function splitStepRole(line: string): { role: TeamRole | null; title: string } {
  const m = line.match(/^\s*(project manager|researcher|builder|client lead)\s*:\s*(.+)$/i);
  if (!m) return { role: null, title: line };
  const role = TEAM_ROLES.find((r) => r.label.toLowerCase() === m[1].toLowerCase())!.value;
  return { role, title: m[2].trim() };
}
/** A step as a line in the edit box: "Builder: Make the first version" */
export function stepLine(step: { title: string; role: TeamRole | null }): string {
  return step.role ? `${teamRoleLabel(step.role)}: ${step.title}` : step.title;
}
