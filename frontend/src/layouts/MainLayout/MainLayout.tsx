import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { Logo } from '@/components/common/Logo';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { useAuth } from '@/context/AuthContext';
import { useAssignmentFileEntries } from '@/features/assignment-files';
import { StreamProvider } from '@/features/live';
import { useBell } from '@/features/live/hooks/useBell';
import { DashboardFiltersProvider } from '@/features/dashboard/DashboardFilters';
import { SectionFiltersProvider } from '@/features/dashboard/sectionFilters';
import { TrailProvider } from '@/features/navigation/TrailContext';
import { canUseChat, isLeadership } from '@/features/navigation/navigation';
import { SectionMenuProvider } from '@/features/navigation/SectionMenu';
import { useTasks } from '@/features/tasks/hooks/useTasks';
import type { Api } from '@/services/apiClient';
import { personaOf } from '@/utils/personas';

/**
 * The logged-in portal as the docs/ui-prototype templates draw it (BPA-125; docs/ui-screen-map.md 11.2 and 11.4): a sidebar column (the logo, the navigation, the persona),
 * the top bar and the page. Dark mode is the templates' one rule: the class "dark" on the shell root (a CSS filter). It is white by default and is not remembered:
 * the state lives here, so a reload, or a logout and a new login, starts white (decision of Ahsan, 27 Nov 2026).
 */
export function MainLayout({ api }: { api: Api }) {
  const { me } = useAuth();
  const [dark, setDark] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const persona = me ? personaOf(me) : null;
  const groups = me?.groups ?? [];
  // BPA-148 (Ahsan, 14 Dec 2026): the Work Packs that wait for an assignment file are rows of My tasks (Production Team), so they count in the badge too, as in the page's "open" figure
  const waitingForFile = useAssignmentFileEntries(api, groups).entries.length;
  const taskCount = (useTasks(api, !isLeadership(groups)).data?.length ?? 0) + waitingForFile; // the badge of the My tasks item (BPA-126); the same query as the task list; none for leadership (BPA-122: 403)

  const unreadMessages = useBell(api, canUseChat(groups)).data?.messages ?? 0; // the badge of the Messages item (BPA-147): the unread chat of the bell, the same query

  // Every navigation, also a click on the link of the page already open, shows the new page from its top.
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.key, location.pathname]);

  // Escape closes the phone drawer (QA review of BPA-125).
  useEffect(() => {
    if (!drawer) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawer(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);

  return (
    <StreamProvider api={api} enabled={!!me && !isLeadership(groups)}>
      <TrailProvider>
        <SectionMenuProvider>
          <div className={dark ? 'shell dark' : 'shell'}>
            <div className="shell__side">
              <div className="shell__logo">
                <Logo />
              </div>
              <Sidebar groups={groups} taskCount={taskCount} unreadMessages={unreadMessages} />
              {persona ? (
                <div className="shell__persona">
                  <span className="shell__avatar" aria-hidden="true">
                    {persona.initials}
                  </span>
                  <span>{persona.name}</span>
                </div>
              ) : null}
            </div>
            {/* BPA-118: the providers wrap the top bar too, so the Leadership bell can read the dashboard figures on every page */}
            <DashboardFiltersProvider api={api}>
              <SectionFiltersProvider>
                <div className="shell__col">
                  <TopBar api={api} dark={dark} onToggleDark={() => setDark((d) => !d)} onOpenMenu={() => setDrawer(true)} />
                  <main className="shell__main">
                    {/* BPA-130: the date range, the project selection and the section filters live here, so they survive moving between screens in the session (and go on a reload or a logout) */}
                    <Outlet />
                  </main>
                </div>
              </SectionFiltersProvider>
            </DashboardFiltersProvider>
            {drawer ? (
              <div className="drawer">
                <div className="drawer__panel">
                  <div className="drawer__head">
                    <span className="drawer__logo">
                      <Logo />
                    </span>
                    <button type="button" className="drawer__close" onClick={() => setDrawer(false)} aria-label="Close menu">
                      ×
                    </button>
                  </div>
                  <Sidebar
                    groups={groups}
                    taskCount={taskCount}
                    unreadMessages={unreadMessages}
                    onNavigate={() => setDrawer(false)}
                  />
                </div>
                <button type="button" className="drawer__shade" onClick={() => setDrawer(false)} aria-label="Close menu" />
              </div>
            ) : null}
          </div>
        </SectionMenuProvider>
      </TrailProvider>
    </StreamProvider>
  );
}
