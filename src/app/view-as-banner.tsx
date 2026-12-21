import { Eye } from "lucide-react";
import { getCurrentProfileOrHide, ROLE_LABEL } from "@/lib/roles";
import { viewAs } from "./view-as-actions";

/**
 * Shown under the header on every page while an admin is viewing as another role,
 * so it's always clear this isn't the admin's own view.
 */
export async function ViewAsBanner() {
  const me = await getCurrentProfileOrHide();
  if (!me?.viewingAs || !me.profile) return null;

  return (
    <div role="region" aria-label="View as" className="bg-ink text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
        <p className="flex flex-wrap items-center gap-2">
          <Eye aria-hidden="true" className="size-5 shrink-0 text-lemon" />
          {/* Staff preview label, like the Bright Path site's (lemon only on black) */}
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-lemon">Staff preview</span>
          <span>
            You&rsquo;re viewing as a <strong>{ROLE_LABEL[me.viewingAs]}</strong> (
            {me.profile.first_name} {me.profile.last_name}): demo data, read-only.
          </span>
        </p>
        <form action={viewAs}>
          <input type="hidden" name="role" value="admin" />
          <button
            type="submit"
            className="rounded border border-white px-3 py-1.5 font-bold text-white hover:bg-white hover:text-ink"
          >
            Back to admin view
          </button>
        </form>
      </div>
    </div>
  );
}
