import { Icon } from '@/components/common/Icon';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { useAuth } from '@/context/AuthContext';
import type { Api } from '@/services/apiClient';

/**
 * The top bar of the docs/ui-prototype templates (docs/ui-screen-map.md 11.2): the menu button (phone only), then "Notifications" (BPA-147: the bell, new tasks and chat; none for a leadership-only
 * user), "Dark mode" and "Logout". The search is not here (Q22 closed 27 Nov 2026). "Logout" stays visible on a phone, where the template hides it (BPA-125 scenario 5).
 */
export function TopBar({
  api,
  dark,
  onToggleDark,
  onOpenMenu,
}: {
  api: Api;
  dark: boolean;
  onToggleDark: () => void;
  onOpenMenu: () => void;
}) {
  const { logout } = useAuth();
  return (
    <header className="topbar">
      <button type="button" className="topbar__menu" onClick={onOpenMenu} aria-label="Open menu">
        <Icon name="menu" />
      </button>
      <div className="topbar__actions">
        <NotificationBell api={api} />
        <button
          type="button"
          className="topbar__icon topbar__icon--plain"
          onClick={onToggleDark}
          aria-pressed={dark}
          aria-label="Dark mode"
          title="Dark mode"
        >
          <Icon name="moon" />
        </button>
        <button type="button" className="topbar__icon" onClick={logout} aria-label="Logout" title="Logout">
          <Icon name="logout" />
        </button>
      </div>
    </header>
  );
}
