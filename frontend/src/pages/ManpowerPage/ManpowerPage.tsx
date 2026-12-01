import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { DashboardControls } from '@/features/dashboard/components/DashboardControls';
import { ManpowerSection } from '@/features/dashboard/components/DashboardSections';
import { WorkersTable } from '@/features/dashboard/components/WorkersTable';
import { useDashboardWorkers } from '@/features/dashboard/hooks/useDashboardReads';
import { personaGroup } from '@/features/dashboard/sections';
import { useTrail } from '@/features/navigation/TrailContext';

/**
 * Manpower (BPA-126 header and columns; BPA-136, U-D100: the page opens like the Dashboard): the "Manpower" section (Direct Hire and Rental by position) first, then the Workers table
 * (docs/ui-prototype/03-Personas-all.html, the Manpower list), each row with its number of Work Packs. The section is the Dashboard's own component; Workers are myPeople data with no read
 * (C20), so the table is WireMock demo data. The route guard hides the page; the backend's 403 is the real check and has no read to guard yet.
 */
export function ManpowerPage() {
  useTrail([{ label: 'Manpower', to: '/manpower' }]);
  const { me } = useAuth();
  const count = useDashboardWorkers(personaGroup(me?.groups ?? []) ?? '').data?.rows.length;
  const base = 'Workers who booked hours on your Work Packs in the selected dates';
  return (
    <>
      <PageHeader
        title="Manpower"
        subtitle={count === undefined ? base : `${base} · ${count} ${count === 1 ? 'Worker' : 'Workers'}`}
        icon="user"
        actions={<DashboardControls />}
      />
      <div className="dashboard-sections">
        <ManpowerSection />
      </div>
      <WorkersTable />
    </>
  );
}
