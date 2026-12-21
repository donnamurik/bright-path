import { getCurrentProfile, getCurrentProfileOrHide, ROLE_LABEL } from "@/lib/roles";
import { VIEWABLE_ROLES } from "@/lib/view-as";
import { AccountMenu, type AccountMenuProps } from "./account-menu";
import { IdleLogout } from "./idle-logout";
import { PersonPicture } from "./person-picture";
import { LoginButton } from "./login-button";
import { logout } from "./login/actions";
import { capitalize } from "@/lib/text";

type CurrentProfile = NonNullable<Awaited<ReturnType<typeof getCurrentProfile>>>;

/**
 * What the account button shows (role, name, picture, View as for admins), for the header on
 * phones and the bottom of the sidebar on computers. The button always shows the
 * person who really logged in; while an admin is viewing as another role, the small
 * label says so.
 */
export function accountMenuProps(me: CurrentProfile): Omit<AccountMenuProps, "panelId" | "placement" | "compact" | "compactOnPhones"> | null {
  if (!me.profile) return null;
  const real = me.realProfile ?? me.profile;
  const isAdmin = real.role === "admin";
  return {
    role: me.viewingAs ? `Viewing as ${ROLE_LABEL[me.viewingAs]}` : ROLE_LABEL[real.role],
    name: `${real.nickname || real.first_name} ${real.last_name}`,
    picture: <PersonPicture person={real} size="sm" />,
    email: me.user.email,
    viewOptions: isAdmin ? VIEWABLE_ROLES.map((r) => ({ role: r, label: capitalize(ROLE_LABEL[r]) })) : undefined,
    viewingAs: me.viewingAs,
    showBlocked: real.role === "student",
  };
}

/**
 * The right side of the header: the account button (role, name, Log out), or a "Log in" button.
 * (Getting around the app is done with the menu: see role-menu.tsx.)
 * It reads the login cookie, so the layout shows it inside <Suspense>. The rest of
 * the page doesn't have to wait for it.
 */
export async function AccountNav() {
  const me = await getCurrentProfileOrHide();
  // The login lookup took too long: show nothing rather than a wrong "Log in" button
  if (me === undefined) return null;

  // Logged out: a "Log in" button (hidden on the pages that have the login form)
  if (!me) return <LoginButton />;

  // Logged in, but the login isn't linked to a profile yet: just a Log out button
  const props = accountMenuProps(me);
  if (!props) {
    return (
      <form action={logout}>
        <button
          type="submit"
          className="rounded border border-ink px-3 py-1.5 font-bold text-ink hover:bg-cream"
        >
          Log out
        </button>
      </form>
    );
  }

  return <AccountMenu {...props} panelId="account-panel-header" compactOnPhones />;
}

/**
 * Logs out after 30 minutes without activity, with a warning first. Shown once per
 * page, outside the header and sidebar, so the warning shows at every screen size (
 * the header is hidden on computers for most roles).
 */
export async function IdleLogoutForLoggedIn() {
  const me = await getCurrentProfileOrHide();
  if (!me?.profile) return null;
  return <IdleLogout />;
}
