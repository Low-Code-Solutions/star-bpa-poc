import { useEffect, useState } from 'react';
import { FilterChips, type FilterChip } from '@/components/common/FilterChips';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { SectionFilter, type FilterGroupDef } from '@/components/common/SectionFilter';
import { Icon } from '@/components/common/Icon';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { SectionPanel } from '@/components/common/SectionPanel';
import { LoadingState, QueryStatus } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import type { TaskSummary } from '@/types/api';
import { showDate } from '@/utils/dates';
import { useDashboardTimeSheets } from '../hooks/useDashboardReads';
import { personaGroup } from '../sections';
import { useSectionFilter } from '../sectionFilters';
import { TimeSheetViewDialog, type TimeSheetRow } from './TimeSheetViewDialog';

// the contract's statuses (BPA-142): Draft is a real status of a line, Rejected is not listed by the read
const STATUSES = ['Draft', 'With Timekeeper', 'With Production Supervisor', 'With PPC Team', 'Returned', 'Approved'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
const PHASES = ['Engineering', 'Cutting', 'Welding', 'Finishing'];
/** The list text of the persona templates when a filter leaves no row (C18), not the Leadership "No rows match". */
const NOTHING_MATCHES = 'Nothing matches your search or filters. Clear filters or widen the date range.';
const LABELS: Record<string, string> = { yardSupervisor: 'Yard Supervisor', status: 'Time sheet status', phase: 'Phase' };

/**
 * The "Time sheets" block of the Time sheets page (BPA-130; docs/ui-prototype/03-Personas-all.html, the time-sheet list, and 02-Leadership-dashboard.html, the Time sheets section): the
 * template's table (Time sheet, Work Pack, Yard Supervisor, Work date, Hours, Status) with a section filter whose groups are **Yard Supervisor first and expanded, with a search box and a count
 * per value**, Time sheet status and Phase. Read from the backend since BPA-142 (no "Demo data" chip): the Yard Supervisor is the
 * supervisor of the Worker's yard (the yard table, ASSUMPTION), absent for a Worker with no yard, whose row is still listed; the values and counts are computed here from the rows and the filtering is client-side only. A filter that leaves no row shows the persona list text (C18) and the chips.
 */
export function TimeSheetsSection({ bookHours }: { bookHours?: { tasks: TaskSummary[]; onOpen: (task: TaskSummary) => void } }) {
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const read = useDashboardTimeSheets(persona);
  const filter = useSectionFilter('timeSheets');
  const data = read.data;
  const rows = data?.rows ?? [];
  const [page, setPage] = useState(0);
  const [viewing, setViewing] = useState<TimeSheetRow | null>(null);

  const countOf = (key: 'yardSupervisor' | 'status' | 'phase', value: string) => rows.filter((r) => r[key] === value).length;
  // the read's id is the full line id (a UUID, the unique key): the cell shows "TS-" and its first 8 characters; any other id is shown as it is (BPA-142)
  const shortId = (id: string) => (UUID.test(id) ? `TS-${id.slice(0, 8).toUpperCase()}` : id);
  const groups: FilterGroupDef[] = [
    {
      key: 'yardSupervisor',
      label: 'Yard Supervisor',
      alwaysOpen: true,
      values: (data?.yardSupervisors ?? []).map((v) => ({ value: v, count: String(countOf('yardSupervisor', v)) })),
    },
    {
      key: 'status',
      label: 'Time sheet status',
      values: STATUSES.map((v) => ({ value: v, count: String(countOf('status', v)) })),
    },
    { key: 'phase', label: 'Phase', values: PHASES.map((v) => ({ value: v, count: String(countOf('phase', v)) })) },
  ];
  const sel = (key: string) => filter.selected[key] ?? [];
  const shown = rows.filter(
    (r) =>
      (!sel('yardSupervisor').length || (r.yardSupervisor !== undefined && sel('yardSupervisor').includes(r.yardSupervisor))) &&
      (!sel('status').length || sel('status').includes(r.status)) &&
      (!sel('phase').length || sel('phase').includes(r.phase)),
  );
  const chips: FilterChip[] = Object.keys(LABELS).flatMap((k) =>
    sel(k).map((v) => ({ key: `${k}|${v}`, label: `${LABELS[k]}: ${v}` })),
  );
  // newest first (Ahsan, 8 Dec 2026): the latest work date, then the later Work Pack number
  const newest = [...shown].sort(
    (a, b) => b.workDate.localeCompare(a.workDate) || b.workpackNumber.localeCompare(a.workpackNumber),
  );
  const filterKey = JSON.stringify(filter.selected);
  useEffect(() => setPage(0), [filterKey]); // a new filter starts at the first page
  const at = Math.min(page, Math.max(0, Math.ceil(newest.length / PAGE_SIZE) - 1));
  const tableRows: ListRow[] = newest.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE).map((r) => ({
    key: r.id,
    cells: [shortId(r.id), r.workpackNumber, r.yardSupervisor ?? '–', showDate(r.workDate), `${r.hours} h`, r.status],
    // BPA-146: the Supervisor's way into Book hours is an icon on the rows of a Work Pack that has an open Book hours task
    action: (
      <span className="row-actions">
        <button
          type="button"
          className="row-action row-action--icon"
          aria-label={`View time sheet ${shortId(r.id)}`}
          title="View"
          onClick={() => setViewing(r)}
        >
          <Icon name="eye" size={18} strokeWidth={1.8} />
        </button>
        {bookHours?.tasks.some((t) => t.workpackNumber === r.workpackNumber) ? (
          <button
            type="button"
            className="row-action row-action--icon"
            aria-label={`Book hours ${r.workpackNumber}`}
            title="Book hours"
            onClick={() => bookHours.onOpen(bookHours.tasks.find((t) => t.workpackNumber === r.workpackNumber) as TaskSummary)}
          >
            <Icon name="clock" size={18} strokeWidth={1.8} />
          </button>
        ) : null}
      </span>
    ),
  }));

  // the section (a region) appears once its read has answered, so the pill never opens on an empty list; until then a plain placeholder
  if (read.isPending) {
    return read.isLoading ? <LoadingState /> : null;
  }

  return (
    <SectionPanel
      id="h-ts"
      headless // BPA-146: the Time sheets page header already says it
      title="Time sheets"
      subtitle="Time sheets in the selected dates, by Yard Supervisor, status and phase."
      icon="clock"
      actions={
        data ? (
          <SectionFilter
            groups={groups}
            selected={filter.selected}
            onToggle={filter.toggle}
            onSelectAll={filter.selectAll}
            onClear={filter.clear}
          />
        ) : undefined
      }
    >
      <QueryStatus query={read} cards={1} />
      {data ? (
        <>
          <FilterChips
            chips={chips}
            onRemove={(k) => {
              const [group, value] = k.split('|');
              filter.toggle(group, value);
            }}
            onClear={filter.clear}
          />
          <ListTable
            label="Time sheets by Yard Supervisor"
            columns={['Time sheet', 'Work Pack', 'Yard Supervisor', 'Work date', 'Hours', 'Status']}
            rows={tableRows}
            empty={NOTHING_MATCHES}
          />
          <Pager page={at} total={newest.length} onChange={setPage} />
          {viewing ? <TimeSheetViewDialog row={viewing} shortId={shortId(viewing.id)} onClose={() => setViewing(null)} /> : null}
        </>
      ) : null}
    </SectionPanel>
  );
}
