import { useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { KpiTile } from '@/components/common/KpiTile';
import { ListTable } from '@/components/common/ListTable';
import { PageHeader } from '@/components/common/PageHeader';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { SectionPanel } from '@/components/common/SectionPanel';
import { EmptyState, QueryStatus } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import { apiClient } from '@/services/apiClient';
import { useTrail, type TrailItem } from '@/features/navigation/TrailContext';
import { showDate } from '@/utils/dates';
import { shortId } from '@/utils/timeSheetId';
import { useDashboardWorker } from '../hooks/useDashboardReads';
import { personaGroup } from '../sections';
import { PALETTE } from '@/styles/palette';

const NO_HOURS = 'No hours booked in your projects';
const NO_SHEETS = 'No time sheets';

/**
 * The Worker detail (BPA-133, U-D98; docs/ui-prototype/03-Personas-all.html `wkd` for the blocks and columns, 02-Leadership-dashboard.html for the four tiles): a read-only Worker block,
 * the four tiles, "Hours by Work Pack and phase" and "Time sheets". Every block is read from the backend since BPA-141. A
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

  // BPA-148 (Ahsan, 17 Dec 2026): ten rows a page in the two tables; the page is kept inside the rows if they shrink under a later read
  const [hoursPage, setHoursPage] = useState(0);
  const [sheetsPage, setSheetsPage] = useState(0);
  const pageOf = <T,>(rows: T[], requested: number) => {
    const page = Math.min(requested, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
    return { page, shown: rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE) };
  };
  const hoursRows = pageOf(worker?.hours ?? [], hoursPage);
  const sheetRows = pageOf(worker?.timeSheets ?? [], sheetsPage);
  const approved = worker?.hours.reduce((sum, h) => sum + h.approvedHours, 0) ?? 0;
  const inApproval = worker?.hours.reduce((sum, h) => sum + h.inApprovalHours, 0) ?? 0;
  const workPacks = new Set(worker?.hours.map((h) => h.workpackNumber)).size;
  // BPA-148 (Ahsan, 17 Dec 2026): the Project column shows the project name as the prototype does, from the Work Pack list the user already reads (the reference when no name is known)
  const names = useWorkPackList(
    useMemo(() => apiClient(), []),
    {},
  );
  const projectName = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of Array.isArray(names.data) ? names.data : []) if (w.projectName) m.set(w.projectRef, w.projectName);
    return m;
  }, [names.data]);
  const facts: Array<[string, string]> = worker
    ? [
        ['Badge No.', worker.badgeNo],
        ['Name', worker.name],
        ['Position', worker.position],
        ['Employee Type', worker.employeeType],
        ['Department', worker.department],
        ...(worker.yardSupervisor ? ([['Yard Supervisor', worker.yardSupervisor]] as Array<[string, string]>) : []),
        ['Leave', worker.onLeave ? 'On approved leave today' : 'None today'],
      ]
    : [];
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
        <div className="worker-detail">
          <div className="dashboard-sections worker-detail__main">
            <SectionPanel id="wd-worker" title="Worker" icon="user">
              <dl className="worker-facts">
                {facts.map(([label, value]) => (
                  <div key={label} className="worker-facts__item">
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </SectionPanel>
            <SectionPanel id="wd-hours" title="Hours by Work Pack and phase" icon="clock">
              <ListTable
                label="Hours by Work Pack and phase"
                columns={['Work Pack', 'Project', 'Phase', 'Approved', 'In approval']}
                rows={hoursRows.shown.map((h) => ({
                  key: `${h.workpackNumber}|${h.phase}`,
                  cells: [
                    h.workpackNumber,
                    projectName.get(h.projectRef) ?? h.projectRef,
                    h.phase,
                    `${h.approvedHours} h`,
                    `${h.inApprovalHours} h`,
                  ],
                }))}
                empty={NO_HOURS}
              />
              <Pager page={hoursRows.page} total={worker.hours.length} onChange={setHoursPage} />
            </SectionPanel>
            <SectionPanel id="wd-sheets" title="Time sheets" icon="wp">
              <ListTable
                label="Time sheets"
                columns={['Time sheet', 'Work date', 'Work Pack', 'Phase', 'Hours', 'Status']}
                rows={sheetRows.shown.map((t) => ({
                  key: t.id,
                  cells: [shortId(t.id), showDate(t.workDate), t.workpackNumber, t.phase, `${t.hours} h`, t.status],
                }))}
                empty={NO_SHEETS}
              />
              <Pager page={sheetRows.page} total={worker.timeSheets.length} onChange={setSheetsPage} />
            </SectionPanel>
          </div>
          <div className="dashboard-sections worker-detail__side">
            <SectionPanel id="wd-summary" title="Hours summary" icon="hourglass">
              <div className="kpi-stack">
                <KpiTile label="Approved hours" dot="#D0D5DD" value={`${approved} h`} />
                <KpiTile label="Hours in approval" dot={PALETTE.primary} value={`${inApproval} h`} />
                <KpiTile label="Work Packs" dot={PALETTE.text} value={String(workPacks)} />
                <KpiTile label="Time-sheet lines" dot="#B88A00" value={String(worker.timeSheets.length)} />
              </div>
            </SectionPanel>
          </div>
        </div>
      ) : null}
    </>
  );
}
