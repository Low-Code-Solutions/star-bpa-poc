import { useMemo, useState } from 'react';
import { Pager, PAGE_SIZE } from '@/components/common/Pager';
import { HeatTable } from '@/components/common/HeatTable';
import { SectionPanel } from '@/components/common/SectionPanel';
import { SegmentedTabs } from '@/components/common/SegmentedTabs';
import { QueryStatus } from '@/components/common/StateView';
import { useDashboardProjects, useDashboardTimeSheets, useDashboardWorkPackHours } from '../hooks/useDashboardReads';
import { timeSheetHeat, type TimeSheetView } from '../reports/heat';

const VIEWS: readonly TimeSheetView[] = ['Project', 'Facility Type', 'Yard Supervisor'];
const SORTS = ['Name', 'Returned'] as const;

/**
 * The Production Time Sheet heatmap of the Leadership Time sheets screen (BPA-118 checkpoint 3; docs/ui-prototype/02-Leadership-dashboard.html): time sheets counted by status for each Project,
 * Facility Type or Yard Supervisor, sortable by the Returned column. A line has no project, so it takes the project of its Work Pack (the Work Pack hours read) and the Facility Type of that
 * project (the project list): ASSUMPTION. The tiles and the click-through drawer of the prototype are not built.
 */
export function LeadershipTimeSheetHeat() {
  const sheets = useDashboardTimeSheets('');
  const packs = useDashboardWorkPackHours('');
  const projects = useDashboardProjects();
  const [view, setView] = useState<TimeSheetView>('Project');
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Name');
  const [page, setPage] = useState(0);
  const heat = useMemo(() => {
    if (!sheets.data) {
      return undefined;
    }
    const projectOf = new Map((packs.data?.rows ?? []).map((r) => [r.workpackNumber, r.projectRef]));
    const facility = new Map((projects.data?.rows ?? []).map((p) => [p.projectRef, p.facilityType]));
    return timeSheetHeat(
      sheets.data.rows,
      view,
      { projectOf, facilityOf: (p) => facility.get(p) },
      sort === 'Returned' ? 'Returned' : undefined,
    );
  }, [sheets.data, packs.data, projects.data, view, sort]);
  const at = Math.min(page, Math.max(0, Math.ceil((heat?.rows.length ?? 0) / PAGE_SIZE) - 1));
  return (
    <SectionPanel id="h-ts" title="Production Time Sheet" subtitle="Time sheets by status in the selected dates." icon="clock">
      <QueryStatus query={sheets} cards={1} />
      <div className="seg-row">
        <SegmentedTabs
          label="Group time sheets by"
          options={VIEWS}
          value={view}
          onChange={(v) => {
            setView(v);
            setPage(0);
          }}
        />
        <SegmentedTabs
          label="Sort by"
          options={SORTS}
          value={sort}
          onChange={(s) => {
            setSort(s);
            setPage(0);
          }}
        />
      </div>
      {heat ? (
        <>
          <HeatTable
            label="Production Time Sheet heatmap"
            first={view}
            columns={heat.columns}
            rows={heat.rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE)}
            empty="No time sheets in the selected dates."
          />
          <Pager page={at} total={heat.rows.length} onChange={setPage} />
        </>
      ) : null}
    </SectionPanel>
  );
}
