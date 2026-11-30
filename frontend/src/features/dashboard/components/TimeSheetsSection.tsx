import { FilterChips, type FilterChip } from '@/components/common/FilterChips';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { SectionFilter, type FilterGroupDef } from '@/components/common/SectionFilter';
import { SectionPanel } from '@/components/common/SectionPanel';
import { LoadingState, QueryStatus } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { showDate } from '@/utils/dates';
import { useDashboardTimeSheets } from '../hooks/useDashboardReads';
import { personaGroup } from '../sections';
import { useSectionFilter } from '../sectionFilters';

const STATUSES = ['With Timekeeper', 'With Production Supervisor', 'With PPC Team', 'Returned', 'Approved', 'Rejected'];
const PHASES = ['Engineering', 'Cutting', 'Welding', 'Finishing'];
/** The list text of the persona templates when a filter leaves no row (C18), not the Leadership "No rows match". */
const NOTHING_MATCHES = 'Nothing matches your search or filters. Clear filters or widen the date range.';
const LABELS: Record<string, string> = { yardSupervisor: 'Yard Supervisor', status: 'Time sheet status', phase: 'Phase' };

/**
 * The "Time sheets" block of the Time sheets page (BPA-130; docs/ui-prototype/03-Personas-all.html, the time-sheet list, and 02-Leadership-dashboard.html, the Time sheets section): the
 * template's table (Time sheet, Work Pack, Yard Supervisor, Work date, Hours, Status) with a section filter whose groups are **Yard Supervisor first and expanded, with a search box and a count
 * per value**, Time sheet status and Phase. The Yard Supervisor has no source in the POC (SOR Notes: myPeople, read-only; no column, no read), so the whole block is demo data from WireMock
 * ("Demo data"); the values and counts are computed here from the rows and the filtering is client-side only. A filter that leaves no row shows the persona list text (C18) and the chips.
 */
export function TimeSheetsSection() {
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const read = useDashboardTimeSheets(persona);
  const filter = useSectionFilter('timeSheets');
  const data = read.data;
  const rows = data?.rows ?? [];

  const countOf = (key: 'yardSupervisor' | 'status' | 'phase', value: string) => rows.filter((r) => r[key] === value).length;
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
      (!sel('yardSupervisor').length || sel('yardSupervisor').includes(r.yardSupervisor)) &&
      (!sel('status').length || sel('status').includes(r.status)) &&
      (!sel('phase').length || sel('phase').includes(r.phase)),
  );
  const chips: FilterChip[] = Object.keys(LABELS).flatMap((k) =>
    sel(k).map((v) => ({ key: `${k}|${v}`, label: `${LABELS[k]}: ${v}` })),
  );
  const tableRows: ListRow[] = shown.map((r) => ({
    key: r.id,
    cells: [r.id, r.workpackNumber, r.yardSupervisor, showDate(r.workDate), `${r.hours} h`, r.status, ''],
  }));

  // the section (a region) appears once its read has answered, so the pill never opens on an empty list; until then a plain placeholder
  if (read.isPending) {
    return read.isLoading ? <LoadingState /> : null;
  }

  return (
    <SectionPanel
      id="h-ts"
      title="Time sheets"
      subtitle="Time sheets in the selected dates, by Yard Supervisor, status and phase."
      icon="clock"
      demo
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
        </>
      ) : null}
    </SectionPanel>
  );
}
