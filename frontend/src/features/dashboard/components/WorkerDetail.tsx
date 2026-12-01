import { useLocation } from 'react-router';
import { KpiTile } from '@/components/common/KpiTile';
import { ListTable } from '@/components/common/ListTable';
import { PageHeader } from '@/components/common/PageHeader';
import { SectionPanel } from '@/components/common/SectionPanel';
import { EmptyState, QueryStatus } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { useTrail, type TrailItem } from '@/features/navigation/TrailContext';
import { showDate } from '@/utils/dates';
import { useDashboardWorker } from '../hooks/useDashboardReads';
import { personaGroup } from '../sections';

const NO_HOURS = 'No hours booked in your projects';
const NO_SHEETS = 'No time sheets';

/**
 * The Worker detail (BPA-133, U-D98; docs/ui-prototype/03-Personas-all.html `wkd` for the blocks and columns, 02-Leadership-dashboard.html for the four tiles): a read-only Worker block,
 * the four tiles, "Hours by Work Pack and phase" and "Time sheets". No endpoint reads a Worker, his leave or his hours by approval stage (C20), so every block is WireMock demo data. A
 * detail ignores the dates, the projects and the section filters (U-D92): its read takes the badge number only, and no filter control is drawn. The trail is Dashboard › Manpower › name, or the
 * page it was opened from (router state `from`, set by the page that links here, e.g. a project's Workers section, BPA-131).
 * ASSUMPTIONS: hours "in approval" are the lines With Timekeeper, With Production Supervisor or With PPC Team (the template of the persona app; Draft, Returned and Rejected are in neither).
 */
export function WorkerDetail({ badgeNo }: { badgeNo: string }) {
  const { me } = useAuth();
  const read = useDashboardWorker(personaGroup(me?.groups ?? []) ?? '', badgeNo);
  const worker = read.data ?? undefined;
  const from = (useLocation().state as { from?: TrailItem | TrailItem[] } | null)?.from; // BPA-131: a list, e.g. Projects › a project
  useTrail([...(from ? [from].flat() : [{ label: 'Manpower', to: '/manpower' }]), { label: worker?.name ?? badgeNo }]);

  const approved = worker?.hours.reduce((sum, h) => sum + h.approvedHours, 0) ?? 0;
  const inApproval = worker?.hours.reduce((sum, h) => sum + h.inApprovalHours, 0) ?? 0;
  const workPacks = new Set(worker?.hours.map((h) => h.workpackNumber)).size;
  return (
    <>
      <PageHeader
        title={worker?.name ?? badgeNo}
        subtitle={worker ? `${worker.badgeNo} · ${worker.position} · ${worker.employeeType}` : undefined}
        icon="user"
      />
      <QueryStatus query={read} cards={1} />
      {read.data === null ? (
        <EmptyState title="Worker not found" text="No Worker with this Badge No. is in your projects." />
      ) : null}
      {worker ? (
        <div className="dashboard-sections worker-detail">
          <SectionPanel id="wd-summary" title="Hours summary" icon="clock" demo>
            <div className="kpi-grid">
              <KpiTile label="Approved hours" dot="#2E9A5E" value={`${approved} h`} sub="Signed off by the PPC Team" />
              <KpiTile
                label="Hours in approval"
                dot="#B88A00"
                value={`${inApproval} h`}
                sub="With Timekeeper, Production Supervisor or PPC Team"
              />
              <KpiTile
                label="Work Packs"
                dot="#289CC1"
                value={String(workPacks)}
                sub={`${worker.timeSheets.length} time-sheet lines`}
              />
              <KpiTile
                label="Leave"
                dot="#8E6CC9"
                value={worker.onLeave ? 'On approved leave today' : 'None today'}
                sub="From myPeople"
              />
            </div>
          </SectionPanel>
          <SectionPanel id="wd-worker" title="Worker · read only from myPeople" icon="user" demo>
            <dl className="worker-facts">
              <dt>Badge No.</dt>
              <dd>{worker.badgeNo}</dd>
              <dt>Name</dt>
              <dd>{worker.name}</dd>
              <dt>Position</dt>
              <dd>{worker.position}</dd>
              <dt>Employee Type</dt>
              <dd>{worker.employeeType}</dd>
              <dt>Department</dt>
              <dd>{worker.department}</dd>
            </dl>
          </SectionPanel>
          <SectionPanel id="wd-hours" title="Hours by Work Pack and phase" icon="chart" demo>
            <ListTable
              label="Hours by Work Pack and phase"
              columns={['Work Pack', 'Project', 'Phase', 'Approved', 'In approval']}
              rows={worker.hours.map((h) => ({
                key: `${h.workpackNumber}|${h.phase}`,
                cells: [h.workpackNumber, h.projectRef, h.phase, `${h.approvedHours} h`, `${h.inApprovalHours} h`],
              }))}
              empty={NO_HOURS}
            />
          </SectionPanel>
          <SectionPanel id="wd-sheets" title="Time sheets" icon="clock" demo>
            <ListTable
              label="Time sheets"
              columns={['Time sheet', 'Work date', 'Work Pack', 'Phase', 'Hours', 'Status']}
              rows={worker.timeSheets.map((t) => ({
                key: t.id,
                cells: [t.id, showDate(t.workDate), t.workpackNumber, t.phase, `${t.hours} h`, t.status],
              }))}
              empty={NO_SHEETS}
            />
          </SectionPanel>
        </div>
      ) : null}
    </>
  );
}
