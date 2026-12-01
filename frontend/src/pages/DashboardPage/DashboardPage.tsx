import type { ReactNode } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { DashboardControls } from '@/features/dashboard/components/DashboardControls';
import {
  ManHoursSection,
  ManpowerSection,
  NeedsAttentionSection,
  NoProjectSelected,
  PhaseSection,
  ProgressSection,
  ProjectsSection,
  SummarySection,
  TasksPendingSection,
  WaitingSection,
} from '@/features/dashboard/components/DashboardSections';
import { useDashboardFilters } from '@/features/dashboard/DashboardFilters';
import { sectionsFor, type SectionNumber } from '@/features/dashboard/sections';
import { useMyProjects } from '@/features/projects';
import { isLeadership } from '@/features/navigation/navigation';
import { TasksPage } from '@/pages/TasksPage';
import type { Api } from '@/services/apiClient';
import { personaOf } from '@/utils/personas';

/**
 * The Dashboard (BPA-125 header; BPA-127 sections; docs/ui-screen-map.md 11.3): the page header "Dashboard" with "<Role> · <Department> · <n> assigned projects", the date range and the
 * project picker, and the sections of the persona's role in the agreed order (U-D84, U-D86). With no project selected one block replaces every section (BPA-127 sc.3). Below the sections
 * the task list and the panels that were the home page stay until their own pages exist (plan BPA-127 Q7); the task list is also where "Start Work Pack request" is.
 */
export function DashboardPage({ api }: { api: Api }) {
  // the date range, the project selection and the section filters are provided by the layout (BPA-130), so they survive navigating away and back
  return <DashboardBody api={api} />;
}

function DashboardBody({ api }: { api: Api }) {
  const { me } = useAuth();
  const projects = useMyProjects(api);
  const filters = useDashboardFilters();
  if (!me) {
    return null;
  }
  const persona = personaOf(me);
  const count = projects.data ? projects.data.length : null;
  const subtitle = [
    persona.name,
    persona.department,
    count === null ? null : `${count} assigned ${count === 1 ? 'project' : 'projects'}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const none = filters.allProjects.length > 0 && filters.projects.length === 0;
  const section: Record<SectionNumber, ReactNode> = {
    1: <SummarySection key={1} api={api} />,
    2: <NeedsAttentionSection key={2} api={api} />,
    3: <WaitingSection key={3} />,
    4: <ProgressSection key={4} api={api} />,
    5: <ProjectsSection key={5} api={api} />,
    6: <TasksPendingSection key={6} />,
    7: <ManHoursSection key={7} />,
    8: <PhaseSection key={8} />,
    9: <ManpowerSection key={9} />,
  };
  return (
    <>
      <PageHeader title="Dashboard" subtitle={subtitle} icon="dash" actions={<DashboardControls />} />
      {none ? (
        <NoProjectSelected onSelectAll={() => filters.setProjects(null)} />
      ) : (
        <div className="dashboard-sections">{sectionsFor(me.groups).map((n) => section[n])}</div>
      )}
      {isLeadership(me.groups) ? null : <TasksPage api={api} />}{' '}
      {/* BPA-122, BPA-118: leadership sees no task list, prints, alerts or upload; the backend refuses those reads */}
    </>
  );
}
