import { Link, useLocation } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { currentKey, menuFor } from '@/features/navigation/navigation';
import { useSectionMenuState } from '@/features/navigation/SectionMenu';

/**
 * The portal's one menu (BPA-126; docs/ui-screen-map.md 11.4): Dashboard, My tasks (Tasks pending for Leadership), then the modules of the persona, in the template's order,
 * with the template's icons; the current page is highlighted, and a sub-page keeps its parent highlighted. "My tasks" shows the number of open tasks when above 0.
 * The groups come in as a prop from MainLayout (the portal's group gating is prop-based, and a bare <Sidebar /> has no AuthProvider); this only hides the item,
 * the backend's 403 is the real check (ADR 0004). onNavigate lets the phone drawer close when an item is tapped (BPA-125).
 */
export function Sidebar({
  groups = [],
  onNavigate,
  taskCount = 0,
  unreadMessages = 0,
}: {
  groups?: string[];
  onNavigate?: () => void;
  taskCount?: number;
  unreadMessages?: number;
}) {
  const { pathname } = useLocation();
  const current = currentKey(pathname);
  const sections = useSectionMenuState(); // BPA-131: the items of a page with sections, drawn under "Projects"
  return (
    <nav aria-label="Main" className="sidebar">
      <ul>
        {menuFor(groups).map((item) => (
          <li key={item.key}>
            <Link
              to={item.to}
              className="sidebar__item"
              aria-current={current === item.key ? 'page' : undefined}
              onClick={onNavigate}
            >
              <Icon name={item.icon} strokeWidth={1.8} />
              {item.label}
              {item.key === 'tasks' && taskCount > 0 ? (
                <span className="sidebar__badge" aria-label={`${taskCount} open`}>
                  {taskCount}
                </span>
              ) : null}
              {item.key === 'messages' && unreadMessages > 0 ? (
                <span className="sidebar__badge" aria-label={`${unreadMessages} unread`}>
                  {unreadMessages}
                </span>
              ) : null}
            </Link>
            {item.key === 'projects' && sections.items ? (
              <ul className="sidebar__sub" aria-label="Sections">
                {sections.items.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      className="sidebar__subitem"
                      aria-current={sections.active === s.id ? 'true' : undefined}
                      onClick={() => {
                        sections.select(s.id);
                        onNavigate?.();
                      }}
                    >
                      {s.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </nav>
  );
}
