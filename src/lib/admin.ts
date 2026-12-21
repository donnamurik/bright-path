import { getEditor, requireRole, type Profile } from "@/lib/roles";

/**
 * Only lets admins through. Use it at the top of every admin page AND every admin action.
 * (A shortcut for requireRole("admin"): see src/lib/roles.ts.)
 */
export async function requireAdmin() {
  return requireRole("admin");
}

/**
 * For admin server actions that change something: the admin who's asking, or null (not an
 * admin, or using "View as", which is read-only). One place, so every action checks the same way.
 */
export async function getActingAdmin(): Promise<Profile | null> {
  const editor = await getEditor();
  if ("error" in editor || editor.profile.role !== "admin") return null;
  return editor.profile;
}


