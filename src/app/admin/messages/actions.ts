"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActingAdmin } from "@/lib/admin";
import { readMessageFilters, refreshStatuses } from "@/lib/messages";
import { messageLogLink } from "./links";

/**
 * Admin, on the Message Log (part 3): "Check for Updates" asks Bird for the latest
 * delivery status of recent messages. A plain form, so it works without JavaScript; afterwards
 * the page comes back with the same filters and ?checked=<how many changed> (or ?checked=error).
 */
export async function checkForUpdates(formData: FormData): Promise<void> {
  // Keep the filters that were showing (read again, so only valid ones come back)
  const filters = readMessageFilters({
    channel: formData.get("channel")?.toString(),
    status: formData.get("status")?.toString(),
    from: formData.get("from")?.toString(),
    to: formData.get("to")?.toString(),
  });

  const admin = await getActingAdmin();
  if (!admin) redirect(messageLogLink(filters, { checked: "error" }));

  let checked: string;
  try {
    checked = String(await refreshStatuses());
  } catch (e) {
    console.error("Checking with Bird failed:", (e as Error).message);
    checked = "error";
  }
  revalidatePath("/admin/messages");
  redirect(messageLogLink(filters, { checked }));
}
