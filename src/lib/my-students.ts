import { supabase as adminDb } from "@/lib/clients";
import { cards, type Person } from "@/lib/groups";
import type { Stage } from "@/lib/my-path-data";
import type { Profile } from "@/lib/roles";

/**
 * My Students (Dec 10 and 12): the students a facilitator works with (the
 * groups they lead), or every student for admins, with what staff may always see of each student's My
 * Path: their stage, first and second career choice and Career Wheel interests (for mentor
 * matching). Never their roadmap, values, mission or portfolio here: those show on their profile only
 * if they share them (src/app/people/[id]/page.tsx, through the my_path_cards view).
 * Names follow the profile_cards rule (cards in groups.ts). Read with the secret key after the
 * role check; the my_path_cards view says the same for staff. Throws if the database fails.
 */
export type StudentRow = {
  person: Person;
  groups: { id: string; name: string }[];
  /** Their group's project title, if their group has one */
  project: string | null;
  stage: Stage | null;
  firstChoice: string | null;
  secondChoice: string | null;
  interests: string[];
  /** Their grade band, set by an admin ("9-10" or "11-12") */
  tier: string | null;
};

export async function getMyStudents(profile: Profile): Promise<StudentRow[]> {
  if (profile.role !== "instructor" && profile.role !== "admin") return [];

  // Which groups: the ones they lead (admins: every group)
  let classIds: string[] | null = null;
  if (profile.role === "instructor") {
    const { data, error } = await adminDb.from("class_instructors").select("class_id").eq("instructor_id", profile.id);
    if (error) failed(error.message);
    classIds = (data ?? []).map((r) => r.class_id as string);
    if (classIds.length === 0) return [];
  }

  let enrolledQ = adminDb.from("enrollments").select("class_id, student_id");
  if (classIds) enrolledQ = enrolledQ.in("class_id", classIds);
  let studentsQ = adminDb.from("profiles").select("id, tier").eq("role", "student");
  const [enrolled, classes, projects] = await Promise.all([
    enrolledQ,
    // Career groups only (Dec 16): peer groups aren't shown as a student's groups here
    (classIds
      ? adminDb.from("classes").select("id, name").eq("kind", "career").in("id", classIds)
      : adminDb.from("classes").select("id, name").eq("kind", "career")),
    (classIds ? adminDb.from("projects").select("class_id, title").in("class_id", classIds) : adminDb.from("projects").select("class_id, title")),
  ]);
  for (const r of [enrolled, classes, projects]) if (r.error) failed(r.error.message);

  // Facilitators: the students in their groups. Admins: every student, in a group or not
  const enrolledIds = [...new Set((enrolled.data ?? []).map((e) => e.student_id as string))];
  if (classIds) {
    if (enrolledIds.length === 0) return [];
    studentsQ = studentsQ.in("id", enrolledIds);
  }
  const { data: students, error: studentsError } = await studentsQ;
  if (studentsError) failed(studentsError.message);
  const ids = (students ?? []).map((g) => g.id as string);
  if (ids.length === 0) return [];

  const [paths, names] = await Promise.all([
    adminDb.from("my_path").select("student_id, stage, first_choice, second_choice, interests").in("student_id", ids),
    cards(profile, ids),
  ]);
  if (paths.error) failed(paths.error.message);

  const className = new Map((classes.data ?? []).map((c) => [c.id as string, c.name as string]));
  const projectOf = new Map((projects.data ?? []).map((p) => [p.class_id as string, p.title as string]));
  const pathOf = new Map((paths.data ?? []).map((p) => [p.student_id as string, p]));
  const tierOf = new Map((students ?? []).map((g) => [g.id as string, (g.tier as string | null) ?? null]));

  return ids
    .flatMap((id) => {
      const person = names.get(id);
      if (!person) return [];
      const groupIds = (enrolled.data ?? []).filter((e) => e.student_id === id).map((e) => e.class_id as string);
      const p = pathOf.get(id);
      return [
        {
          person,
          groups: groupIds.flatMap((g) => (className.has(g) ? [{ id: g, name: className.get(g)! }] : [])),
          project: groupIds.map((g) => projectOf.get(g)).find(Boolean) ?? null,
          stage: (p?.stage as Stage | null) ?? null,
          firstChoice: (p?.first_choice as string | null) ?? null,
          secondChoice: (p?.second_choice as string | null) ?? null,
          interests: (p?.interests as string[] | null) ?? [],
          tier: tierOf.get(id) ?? null,
        },
      ];
    })
    .sort((a, b) => a.person.name.localeCompare(b.person.name));
}

function failed(message: string): never {
  console.error("Loading My Students failed:", message);
  throw new Error("Loading My Students failed");
}
