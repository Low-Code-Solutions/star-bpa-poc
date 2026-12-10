import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { DashboardControls } from '@/features/dashboard/components/DashboardControls';
import { TasksPendingSection } from '@/features/dashboard/components/DashboardSections';
import { LeadershipTasksPending } from '@/features/dashboard/components/LeadershipSections';
import { isLeadership } from '@/features/navigation/navigation';
import { useTrail } from '@/features/navigation/TrailContext';

/**
 * Tasks pending (BPA-148, Ahsan, 10 Dec 2026): the "Tasks pending" section that was section 6 of the Dashboard, on its own page, with the date range and the project picker. It is the Dashboard's own
 * component (the persona's cards, or the Leadership heat tables); the page header says "Tasks pending", so the section draws no second heading. The backend's 403 is the real check.
 */
export function TasksPendingPage() {
  useTrail([{ label: 'Tasks pending', to: '/tasks-pending' }]);
  const { me } = useAuth();
  return (
    <>
      <PageHeader
        title="Tasks pending"
        subtitle="Open work waiting on a step, by type"
        icon="tasks"
        actions={<DashboardControls />}
      />
      <div className="dashboard-sections">
        {me && isLeadership(me.groups) ? <LeadershipTasksPending headless /> : <TasksPendingSection headless />}
      </div>
    </>
  );
}
