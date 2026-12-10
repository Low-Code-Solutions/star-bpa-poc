import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { FilterChips, type FilterChip } from '@/components/common/FilterChips';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import { ListTable } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { ProjectPicker } from '@/components/common/ProjectPicker';
import { SectionFilter, type Selection } from '@/components/common/SectionFilter';
import { EmptyState, QueryState } from '@/components/common/StateView';
import { StatusPill } from '@/components/common/StatusPill';
import { useMyProjects } from '@/features/projects';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';
import { useWorkPackList } from '../../hooks/useWorkPackList';

type Row = NonNullable<ReturnType<typeof useWorkPackList>['data']>[number];

const STATUSES = ['Draft', 'Released', 'In Progress', 'Completed'];
const EMPTY = '–';
/** The list text of the persona templates when a filter leaves no row (C18; docs/ui-prototype/03-Personas-all.html line 341), not the Leadership "No rows match". */
const NOTHING_MATCHES = 'Nothing matches your search or filters. Clear filters or widen the date range.';

const two = (value?: number | null) => (value == null ? EMPTY : Number(value).toFixed(2));
const day = (date?: string | null) => (date ? showDate(date) : EMPTY);

/**
 * The Work Packs a persona sees. ASSUMPTION (Khitaba's default, BPA-146: the prototype): the Workpack Owner's list leaves the Draft Work Packs out, because a Draft is not yet in the owner's hands.
 * The backend still returns them; this is display only.
 */
export function visibleWorkPacks(rows: Row[], groups: string[]): Row[] {
  return groups.includes('workpack-owner') ? rows.filter((r) => r.status !== 'Draft') : rows;
}

/** The text of every cell of a row, for the search ("Search Work Packs" matches any cell). */
function cellsOf(r: Row): string[] {
  return [
    r.workpackNumber,
    r.activityRef,
    r.drawingRef,
    r.departmentRef,
    r.status,
    r.assignmentState ?? '',
    day(r.plannedStartDate),
    day(r.plannedEndDate),
    two(r.approvedPct),
    two(r.earnedManhours),
  ];
}

/**
 * BPA-72, BPA-146: the Work Packs list, read only, as docs/ui-prototype draws a list: a Projects picker, a search ("Search Work Packs", any cell), the Filter pill (Work Pack status), chips,
 * the table with an eye action per row and a pager of ten. The Story's columns stay (C-K) and the "Week ending" control stays (BPA-72, a server filter); every other filter works on the one read,
 * which holds only the Work Packs of the user's projects (BPA-79). There is no create, edit or delete here.
 */
export function WorkPackList({ api, groups = [] }: { api: Api; groups?: string[] }) {
  // BPA-127: the Dashboard opens this list with a status or a project already chosen (router state)
  const from = useLocation().state as { status?: string; project?: string } | null;
  const [weekEnding, setWeekEnding] = useState('');
  const [statuses, setStatuses] = useState<string[]>(from?.status ? [from.status] : []);
  const [picked, setPicked] = useState<string[] | null>(from?.project ? [from.project] : null); // null: all projects
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const read = useWorkPackList(api, weekEnding ? { weekEnding } : {});
  const mine = useMyProjects(api);

  const all = visibleWorkPacks(read.data ?? [], groups);
  const options = [...new Set([...(mine.data ?? []).map((p) => p.projectRef), ...all.map((r) => r.projectRef)])].sort();
  const selectedProjects = picked ?? options;
  const q = search.trim().toLowerCase();
  const rows = all.filter(
    (r) =>
      selectedProjects.includes(r.projectRef) &&
      (statuses.length === 0 || statuses.includes(r.status)) &&
      (!q || cellsOf(r).some((c) => c.toLowerCase().includes(q))),
  );
  const counts = (s: string) => String(all.filter((r) => selectedProjects.includes(r.projectRef) && r.status === s).length);
  const hasFilter = statuses.length > 0 || q !== '' || weekEnding !== '' || picked !== null;
  const chips: FilterChip[] = [
    ...statuses.map((s) => ({ key: `status:${s}`, label: `Work Pack status: ${s}` })),
    ...(picked ?? []).map((p) => ({ key: `project:${p}`, label: `Project: ${p}` })), // BPA-129: a chip per chosen project
    ...(q ? [{ key: 'search', label: `Search: ${search.trim()}` }] : []), // a search of only spaces is no filter
    ...(weekEnding ? [{ key: 'weekEnding', label: `Week ending: ${weekEnding}` }] : []),
  ];
  const removeChip = (key: string) => {
    setPage(0);
    if (key === 'search') setSearch('');
    else if (key === 'weekEnding') setWeekEnding('');
    else if (key.startsWith('project:')) {
      const left = (picked ?? []).filter((p) => `project:${p}` !== key);
      setPicked(left.length === 0 ? null : left);
    } else setStatuses((s) => s.filter((v) => `status:${v}` !== key));
  };
  const clearAll = () => {
    setStatuses([]);
    setSearch('');
    setWeekEnding('');
    setPicked(null);
    setPage(0);
  };
  const selection: Selection = { status: statuses };
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);

  return (
    <section aria-label="Work Packs list" className="work-pack-list">
      <div className="list-tools">
        <input
          type="search"
          className="list-tools__search"
          aria-label="Search Work Packs"
          placeholder="Search Work Packs"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <ProjectPicker
          options={options}
          selected={selectedProjects}
          onChange={(next) => {
            setPicked(next.length === options.length ? null : next);
            setPage(0);
          }}
        />
        <Field label="Week ending">
          <input
            type="date"
            value={weekEnding}
            onChange={(e) => {
              setWeekEnding(e.target.value);
              setPage(0);
            }}
          />
        </Field>
        <SectionFilter
          groups={[{ key: 'status', label: 'Work Pack status', values: STATUSES.map((s) => ({ value: s, count: counts(s) })) }]}
          selected={selection}
          onToggle={(_, value) => {
            setStatuses((s) => (s.includes(value) ? s.filter((v) => v !== value) : [...s, value]));
            setPage(0);
          }}
          onSelectAll={(_, values) => {
            setStatuses(values);
            setPage(0);
          }}
          onClear={() => {
            setStatuses([]);
            setPage(0);
          }}
        />
      </div>
      <FilterChips chips={chips} onRemove={removeChip} onClear={clearAll} />
      <QueryState query={read} isFailed={(d) => d === null} isEmpty={() => false}>
        {() =>
          selectedProjects.length === 0 && options.length > 0 ? (
            <EmptyState noProject action={{ label: 'Select all projects', onClick: () => setPicked(null) }} />
          ) : all.length === 0 ? (
            <EmptyState action={{ label: 'Clear all filters', onClick: clearAll }} />
          ) : rows.length === 0 ? (
            q ? (
              <p>Work Pack not found</p>
            ) : hasFilter ? (
              <p className="list-empty">{NOTHING_MATCHES}</p>
            ) : (
              <EmptyState action={{ label: 'Clear all filters', onClick: clearAll }} />
            )
          ) : (
            <>
              <ListTable
                label="Work Packs"
                empty={NOTHING_MATCHES}
                columns={[
                  'Work Pack',
                  'Activity',
                  'Drawing',
                  'Department',
                  'Status',
                  'Assignment state',
                  'Planned start',
                  'Planned end',
                  'Approved %',
                  'Earned MH (activity)',
                ]}
                rows={shown.map((r) => ({
                  key: r.workpackNumber,
                  cells: [
                    <strong key="n">{r.workpackNumber}</strong>,
                    r.activityRef,
                    r.drawingRef,
                    r.departmentRef,
                    <StatusPill key="s" status={r.status} />,
                    r.assignmentState ?? EMPTY,
                    day(r.plannedStartDate),
                    day(r.plannedEndDate),
                    <span
                      key="p"
                      title={r.approvedWeekEnding ? `Latest Locked week: ${showDate(r.approvedWeekEnding)}` : undefined}
                    >
                      {two(r.approvedPct)}
                    </span>,
                    <span
                      key="e"
                      title={
                        r.approvedWeekEnding
                          ? `Activity ${r.activityRef}, latest Locked week: ${showDate(r.approvedWeekEnding)}`
                          : undefined
                      }
                    >
                      {two(r.earnedManhours)}
                    </span>,
                  ],
                  action: (
                    <Link
                      className="row-action row-action--icon"
                      to={`/workpacks/${r.workpackNumber}`}
                      aria-label={`View ${r.workpackNumber}`}
                      title="View"
                    >
                      <Icon name="eye" size={18} strokeWidth={1.8} />
                    </Link>
                  ),
                }))}
              />
              <Pager page={at} total={rows.length} onChange={setPage} />
            </>
          )
        }
      </QueryState>
    </section>
  );
}
