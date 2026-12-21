import { supabase as adminDb } from "@/lib/clients";
import { isRealDay, localMidnight, nextDay, readPage } from "@/lib/local-dates";
import { isUuid } from "@/lib/text";
import { ACTION_COLUMNS, toAdminActions, type AdminAction } from "@/lib/review";

/**
 * The audit log: every admin action in Community (hide, show again, remove,
 * allow, "no action needed" on a report, suspend, lift a suspension): who, what and
 * when, newest first.
 * Filters: the action, the admin, and a date range (local dates). 50 per page.
 * Admins only: the page checks that first.
 */

export const AUDIT_PAGE_SIZE = 50;

export const AUDIT_ACTIONS = [
  { action: "allow", label: "Allowed" },
  { action: "hide", label: "Hid" },
  { action: "show", label: "Showed again" },
  { action: "remove", label: "Removed" },
  { action: "dismiss", label: "No action needed" },
  { action: "suspend", label: "Suspended" },
  { action: "lift", label: "Lifted a suspension" },
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number]["action"];

export type AuditFilters = {
  action: AuditAction | null;
  adminId: string | null;
  /** YYYY-MM-DD, in Eastern time */
  from: string | null;
  to: string | null;
  page: number;
};

/** Reads the filters from the page's address (?action=…&admin=…&from=…&to=…&page=…), ignoring anything invalid. */
export function readAuditFilters(params: Record<string, string | undefined>): AuditFilters {
  const action = AUDIT_ACTIONS.find((a) => a.action === params.action)?.action ?? null;
  return {
    action,
    adminId: params.admin && isUuid(params.admin) ? params.admin : null,
    from: isRealDay(params.from) ? params.from : null,
    to: isRealDay(params.to) ? params.to : null,
    page: readPage(params.page),
  };
}

export async function getAuditLog(filters: AuditFilters): Promise<{ rows: AdminAction[]; more: boolean; error: boolean }> {
  let query = adminDb
    .from("moderation_actions")
    .select(ACTION_COLUMNS)
    .order("created_at", { ascending: false })
    .range((filters.page - 1) * AUDIT_PAGE_SIZE, filters.page * AUDIT_PAGE_SIZE); // one extra, to know if there's more
  if (filters.action) query = query.eq("action", filters.action);
  if (filters.adminId) query = query.eq("admin_id", filters.adminId);
  if (filters.from) query = query.gte("created_at", localMidnight(filters.from));
  if (filters.to) query = query.lt("created_at", localMidnight(nextDay(filters.to)));

  const { data, error } = await query;
  if (error) {
    console.error("Loading the audit log failed:", error.message);
    return { rows: [], more: false, error: true };
  }
  return {
    rows: await toAdminActions(data.slice(0, AUDIT_PAGE_SIZE)),
    more: data.length > AUDIT_PAGE_SIZE,
    error: false,
  };
}

/** Everyone who is an admin, for the "Admin" filter. */
export async function listAdmins(): Promise<{ id: string; name: string }[]> {
  const { data } = await adminDb.from("profiles").select("id, first_name, last_name").eq("role", "admin").order("first_name");
  return (data ?? []).map((p) => ({ id: p.id as string, name: `${p.first_name} ${p.last_name}`.trim() }));
}
