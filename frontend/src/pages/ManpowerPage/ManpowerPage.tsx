import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { DashboardControls } from '@/features/dashboard/components/DashboardControls';
import { ManpowerSection } from '@/features/dashboard/components/DashboardSections';
import { LeadershipManpowerPage } from '@/features/dashboard/components/LeadershipManpowerPage';
import { isLeadership } from '@/features/navigation/navigation';
import { WorkersTable } from '@/features/dashboard/components/WorkersTable';
import { useDashboardWorkers } from '@/features/dashboard/hooks/useDashboardReads';
import { personaGroup } from '@/features/dashboard/sections';
import { useTrail } from '@/features/navigation/TrailContext';

/**
 * Manpower (BPA-126 header and columns; BPA-136, U-D100: the page opens like the Dashboard): the "Manpower" section (Direct Hire and Rental by position) first, then the Workers table
 * (docs/ui-prototype/03-Personas-all.html, the Manpower list), each row with its number of Work Packs. The section is the Dashboard's own component; the Workers table is read from the backend
 * (BPA-141). The route guard hides the page; the backend's 403 is the real check.
 */
export function ManpowerPage() {
  useTrail([{ label: 'Manpower', to: '/manpower' }]);
  const { me } = useAuth();
  const count = useDashboardWorkers(personaGroup(me?.groups ?? []) ?? '').data?.rows.length;
  const leadership = me !== undefined && me !== null && isLeadership(me.groups);
  const base = leadership ? 'All projects in the selection' : 'Workers who booked hours on your Work Packs in the selected dates';
  return (
    <>
      <PageHeader
        title="Manpower"
        subtitle={count === undefined ? base : `${base} · ${count} ${count === 1 ? 'Worker' : 'Workers'}`}
        icon="user"
        actions={<DashboardControls />}
      />
      {leadership ? (
        <div className="dashboard-sections">
          <LeadershipManpowerPage />
        </div>
      ) : (
        <>
          <div className="dashboard-sections">
            {/* BPA-146: the page header already says "Manpower" and its sub-line, so the section draws no second heading */}
            {/* BPA-118 review fix: leadership sees the same Manpower widget as on its Dashboard (views, Required vs Available) */}
            <ManpowerSection headless />
          </div>
          <WorkersTable />
        </>
      )}
    </>
  );
}
