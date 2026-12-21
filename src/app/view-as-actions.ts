"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentProfile, HOME } from "@/lib/roles";
import { isViewableRole, VIEW_AS_COOKIE } from "@/lib/view-as";

/**
 * Runs when an admin picks a role under "View as" in the account menu,
 * or clicks "Back to admin view" (role = "admin").
 * Checked on the server: only someone who REALLY logged in as an admin can do this.
 */
export async function viewAs(formData: FormData) {
  const role = String(formData.get("role") ?? "");
  const me = await getCurrentProfile();
  if (me?.realProfile?.role !== "admin") redirect("/");

  const store = await cookies();
  if (isViewableRole(role)) {
    store.set(VIEW_AS_COOKIE, role, {
      httpOnly: true, // the browser's scripts can't read or change it
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8, // ends by itself after 8 hours
    });
  } else {
    store.delete(VIEW_AS_COOKIE);
  }

  revalidatePath("/", "layout"); // refresh the header, menu and banner
  redirect(isViewableRole(role) ? HOME[role] : HOME.admin);
}
