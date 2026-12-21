import { supabase } from "@/lib/clients";
import { refreshStatuses } from "@/lib/messages";
import { profileWithRole } from "@/lib/roles";
import { hideContacts } from "@/lib/text";

// Gets the 50 most recent messages, newest first. Names only: never the email address or phone
// number they went to (decided Nov 23; admins see those in the Message Log, /admin/messages)
function listMessages() {
  return supabase
    .from("messages")
    .select("id, created_at, student_name, channel, subject, status, error")
    .order("created_at", { ascending: false })
    .limit(50);
}

// A send error from Bird can quote the address: facilitators see it without contact details
function withoutContacts<T extends { error: string | null }>(rows: T[]): T[] {
  return rows.map((m) => ({ ...m, error: hideContacts(m.error) }));
}

// GET = "show me the history"
export async function GET() {
  if (!(await profileWithRole(["instructor", "admin"]))) {
    return Response.json({ error: "Please log in as a facilitator or admin." }, { status: 401 });
  }

  const { data, error } = await listMessages();
  if (error) {
    return Response.json({ error: `Database error: ${error.message}` }, { status: 500 });
  }
  return Response.json({ messages: withoutContacts(data) });
}

// POST = "ask Bird for the latest statuses, then show me the history"
export async function POST() {
  if (!(await profileWithRole(["instructor", "admin"]))) {
    return Response.json({ error: "Please log in as a facilitator or admin." }, { status: 401 });
  }

  // Ask Bird for the latest statuses (shared with the admin Message Log, src/lib/messages.ts)
  try {
    await refreshStatuses();
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }

  // Send back the updated history
  const { data, error: listError } = await listMessages();
  if (listError) {
    return Response.json({ error: `Database error: ${listError.message}` }, { status: 500 });
  }
  return Response.json({ messages: withoutContacts(data) });
}
