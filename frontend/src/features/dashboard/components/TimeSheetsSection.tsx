import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { FilterChips, type FilterChip } from '@/components/common/FilterChips';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { SectionFilter, type FilterGroupDef } from '@/components/common/SectionFilter';
import { Icon } from '@/components/common/Icon';
import { ProjectPicker } from '@/components/common/ProjectPicker';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { SectionPanel } from '@/components/common/SectionPanel';
import { LoadingState, QueryStatus } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';
import type { TaskSummary } from '@/types/api';
import { MONTH_LOCK_DAY } from '@/utils/constants';
import { showDate } from '@/utils/dates';
import { useDashboardFilters } from '../DashboardFilters';
import { useDashboardTimeSheets } from '../hooks/useDashboardReads';
import { isoWeek } from '../reports/progress';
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
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "Week 47 is open · Week 46 is cut off · November hours lock on 01-Dec-2026" (the prototype's line; the lock day is app.month-lock-day, ASSUMPTION that the portal mirrors it). */
function weekNote(week: { from: string; to: string }): string {
  const month = Number(week.to.slice(5, 7)) - 1;
  const year = Number(week.to.slice(0, 4));
  const lockMonth = (month + 1) % 12;
  const lockYear = month === 11 ? year + 1 : year;
  const lock = `${String(MONTH_LOCK_DAY).padStart(2, '0')}-${MONTHS[lockMonth]}-${lockYear}`;
  return `Week ${isoWeek(week.to)} is open · Week ${isoWeek(new Date(Date.parse(`${week.to}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10))} is cut off · ${FULL_MONTHS[month]} hours lock on ${lock}`;
}

export function TimeSheetsSection({
  api,
  step,
  week,
  bookHours,
}: {
  api: Api;
  /** the approver step of the persona ("PPC Team"): its status is drawn in the theme colour */
  step?: string;
  week?: { from: string; to: string };
  bookHours?: { tasks: TaskSummary[]; onOpen: (task: TaskSummary) => void };
}) {
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const read = useDashboardTimeSheets(persona);
  const filter = useSectionFilter('timeSheets');
  const data = read.data;
  const rows = data?.rows ?? [];
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const { allProjects, projects, setProjects } = useDashboardFilters();
  const workPacks = useWorkPackList(api, {});
  const projectName = useMemo(
    () => new Map((workPacks.data ?? []).map((w) => [w.workpackNumber, w.projectName])),
    [workPacks.data],
  );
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
  const q = search.trim().toLowerCase();
  const sel = (key: string) => filter.selected[key] ?? [];
  const shown = rows.filter(
    (r) =>
      (!sel('yardSupervisor').length || (r.yardSupervisor !== undefined && sel('yardSupervisor').includes(r.yardSupervisor))) &&
      (!sel('status').length || sel('status').includes(r.status)) &&
      (!sel('phase').length || sel('phase').includes(r.phase)) &&
      (q === '' ||
        [
          shortId(r.id),
          r.workpackNumber,
          projectName.get(r.workpackNumber) ?? '',
          r.yardSupervisor ?? '',
          showDate(r.workDate),
          r.status,
        ].some((c) => c.toLowerCase().includes(q))),
  );
  const chips: FilterChip[] = [
    ...Object.keys(LABELS).flatMap((k) => sel(k).map((v) => ({ key: `${k}|${v}`, label: `${LABELS[k]}: ${v}` }))),
    ...(q ? [{ key: 'search|', label: `Search: ${search.trim()}` }] : []),
  ];
  // newest first (Ahsan, 8 Dec 2026): the latest work date, then the later Work Pack number
  const newest = [...shown].sort(
    (a, b) => b.workDate.localeCompare(a.workDate) || b.workpackNumber.localeCompare(a.workpackNumber),
  );
  const filterKey = JSON.stringify(filter.selected) + q;
  useEffect(() => setPage(0), [filterKey]); // a new filter starts at the first page
  const at = Math.min(page, Math.max(0, Math.ceil(newest.length / PAGE_SIZE) - 1));
  const tableRows: ListRow[] = newest.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE).map((r) => ({
    key: r.id,
    cells: [
      <strong key="t">{shortId(r.id)}</strong>,
      <span key="w">
        {r.workpackNumber}
        {projectName.get(r.workpackNumber) ? (
          <>
            {' · '}
            <Link className="step-hl" to={`/workpacks/${r.workpackNumber}`}>
              {projectName.get(r.workpackNumber)}
            </Link>
          </>
        ) : null}
      </span>,
      r.yardSupervisor ?? '–',
      showDate(r.workDate),
      <span key="h" className="num-cell">{`${r.hours} h`}</span>,
      step !== undefined && r.status === `With ${step}` ? (
        <span key="s" className="step-hl">
          {r.status}
        </span>
      ) : (
        r.status
      ),
    ],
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
    >
      <QueryStatus query={read} cards={1} />
      {data ? (
        <>
          <div className="list-picker">
            <ProjectPicker
              options={allProjects}
              selected={projects}
              onChange={(next) => setProjects(next.length === allProjects.length ? null : next)}
            />
          </div>
          <div className="list-tools">
            <input
              type="search"
              className="list-tools__search"
              aria-label="Search time sheets"
              placeholder="Search time sheets"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <SectionFilter
              groups={groups}
              selected={filter.selected}
              onToggle={filter.toggle}
              onSelectAll={filter.selectAll}
              onClear={filter.clear}
            />
          </div>
          {week ? <p className="list-table__hint">{weekNote(week)}</p> : null}
          <FilterChips
            chips={chips}
            onRemove={(k) => {
              const [group, value] = k.split('|');
              if (group === 'search') setSearch('');
              else filter.toggle(group, value);
            }}
            onClear={() => {
              filter.clear();
              setSearch('');
            }}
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
