import { type ReactNode } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { dataAsOf } from '@/components/common/ListHeaderTools';
import { DashboardControls } from '@/features/dashboard/components/DashboardControls';
import { LeadershipHeaderTools, LeadershipToolbar } from '@/features/dashboard/components/LeadershipControls';
import { isoWeek } from '@/features/dashboard/reports/progress';
import { openWeek } from '@/features/dashboard/sections';
import { useBusinessDate } from '@/features/reference-data';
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
import { LeadershipNeedsAttention } from '@/features/dashboard/components/LeadershipAttention';
import {
  LeadershipManpower,
  LeadershipProgress,
  LeadershipProjects,
  LeadershipSummary,
  LeadershipTasksPending,
} from '@/features/dashboard/components/LeadershipSections';
import { useDashboardFilters } from '@/features/dashboard/DashboardFilters';
import { sectionsFor, type SectionNumber } from '@/features/dashboard/sections';
import { useMyProjects } from '@/features/projects';
import { isLeadership } from '@/features/navigation/navigation';
import { MyVarianceAlerts } from '@/features/progress/components/MyVarianceAlerts';
import type { Api } from '@/services/apiClient';
import { personaOf } from '@/utils/personas';

/**
 * The Dashboard (BPA-125 header; BPA-127 sections; docs/ui-screen-map.md 11.3): the page header "Dashboard" with "<Role> · <Department> · <n> assigned projects", the date range and the
 * project picker, and the sections of the persona's role in the agreed order (U-D84, U-D86). With no project selected one block replaces every section (BPA-127 sc.3). Below the sections
 * the cost controller's and the project manager's "My alerts" stay. BPA-146 (Ahsan, 4 Dec 2026): the task list and the Production Team's assignment files are not on the Dashboard of any persona, they are on My tasks.
 */
export function DashboardPage({ api }: { api: Api }) {
  // the date range, the project selection and the section filters are provided by the layout (BPA-130), so they survive navigating away and back
  return <DashboardBody api={api} />;
}

function DashboardBody({ api }: { api: Api }) {
  const { me } = useAuth();
  const projects = useMyProjects(api);
  const filters = useDashboardFilters();
  const today = useBusinessDate(api);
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
  const leadership = isLeadership(me.groups); // BPA-118: its own Summary, Progress, Projects, Tasks pending and Manpower; the rest are the persona sections
  const section: Record<SectionNumber, ReactNode> = {
    1: leadership ? <LeadershipSummary key={1} /> : <SummarySection key={1} api={api} />,
    2: leadership ? <LeadershipNeedsAttention key={2} /> : <NeedsAttentionSection key={2} api={api} />,
    3: <WaitingSection key={3} />,
    4: leadership ? <LeadershipProgress key={4} /> : <ProgressSection key={4} api={api} />,
    5: leadership ? <LeadershipProjects key={5} /> : <ProjectsSection key={5} api={api} />,
    6: leadership ? <LeadershipTasksPending key={6} /> : <TasksPendingSection key={6} />,
    7: <ManHoursSection key={7} />,
    8: <PhaseSection key={8} />,
    9: leadership ? <LeadershipManpower key={9} /> : <ManpowerSection key={9} />,
  };
  return (
    <>
      {leadership ? (
        <>
          <PageHeader
            title="Dashboard"
            subtitle={`${filters.projects.length === filters.allProjects.length ? 'All' : `${filters.projects.length} of`} ${filters.allProjects.length} projects`}
            icon="dash"
            meta={`Data as of ${dataAsOf()}${today ? ` · Week ${isoWeek(openWeek(today).to)} open` : ''}`}
            actions={<LeadershipHeaderTools />}
          />
          <LeadershipToolbar />
        </>
      ) : (
        <PageHeader title="Dashboard" subtitle={subtitle} icon="dash" actions={<DashboardControls />} />
      )}
      {none ? (
        <NoProjectSelected onSelectAll={() => filters.setProjects(null)} />
      ) : (
        <div className="dashboard-sections">{sectionsFor(me.groups).map((n) => section[n])}</div>
      )}
      {isLeadership(me.groups) ? null : <MyVarianceAlerts api={api} groups={me.groups} />}
      {/* BPA-122, BPA-118: leadership sees no alerts; the backend refuses that read. BPA-146: no task list or assignment files here, they are on My tasks */}
    </>
  );
}
