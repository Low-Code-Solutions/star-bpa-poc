import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { DashboardControls } from '@/features/dashboard/components/DashboardControls';
import { ManHoursSection, PhaseSection } from '@/features/dashboard/components/DashboardSections';
import { WorkPackHoursTable } from '@/features/dashboard/components/WorkPackHoursTable';
import { useDashboardWorkPackHours } from '@/features/dashboard/hooks/useDashboardReads';
import { personaGroup } from '@/features/dashboard/sections';
import { useTrail } from '@/features/navigation/TrailContext';

/**
 * Man-hours (BPA-126 header and columns; BPA-136, U-D100: the page opens like the Dashboard): the sections "Man-hours and progress" and "Man-hours by phase" first, then the Work Pack table
 * (docs/ui-prototype/03-Personas-all.html, the Man-hours list). The sections are the Dashboard's own components; the table is WireMock demo data (no read per Work Pack exists, C20). The route
 * guard hides the page from a persona without the item; the backend's 403 is the real check and has no read to guard yet.
 */
export function ManhoursPage() {
  useTrail([{ label: 'Man-hours', to: '/man-hours' }]);
  const { me } = useAuth();
  const count = useDashboardWorkPackHours(personaGroup(me?.groups ?? []) ?? '').data?.rows.length;
  const base = 'Estimated, earned and approved actual hours per Work Pack';
  return (
    <>
      <PageHeader
        title="Man-hours"
        subtitle={count === undefined ? base : `${base} · ${count} ${count === 1 ? 'Work Pack' : 'Work Packs'}`}
        icon="chart"
        actions={<DashboardControls />}
      />
      <div className="dashboard-sections">
        <ManHoursSection />
        <PhaseSection />
      </div>
      <WorkPackHoursTable />
    </>
  );
}
