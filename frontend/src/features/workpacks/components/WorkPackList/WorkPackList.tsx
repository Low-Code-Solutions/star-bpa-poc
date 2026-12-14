import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { FilterChips, type FilterChip } from '@/components/common/FilterChips';
import { Icon } from '@/components/common/Icon';
import { ListTable } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { ProjectPicker, type ProjectInfo } from '@/components/common/ProjectPicker';
import { getDashboardProjects } from '@/features/dashboard/services/dashboardService';
import { SectionFilter, type Selection } from '@/components/common/SectionFilter';
import { EmptyState, QueryState } from '@/components/common/StateView';
import { StatusPill } from '@/components/common/StatusPill';
import { useMyProjects } from '@/features/projects';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';
import { useWorkPackList } from '../../hooks/useWorkPackList';

export type Row = NonNullable<ReturnType<typeof useWorkPackList>['data']>[number];

const STATUSES = ['Draft', 'Released', 'In Progress', 'Completed'];
const EMPTY = '–';
/** The list text of the persona templates when a filter leaves no row (C18; docs/ui-prototype/03-Personas-all.html line 341), not the Leadership "No rows match". */
const NOTHING_MATCHES = 'Nothing matches your search or filters. Clear filters or widen the date range.';

/**
 * The Work Packs a persona sees. ASSUMPTION (Khitaba's default, BPA-146: the prototype): the Workpack Owner's list leaves the Draft Work Packs out, because a Draft is not yet in the owner's hands.
 * The backend still returns them; this is display only.
 */
export function visibleWorkPacks(rows: Row[], groups: string[]): Row[] {
  return groups.includes('workpack-owner') ? rows.filter((r) => r.status !== 'Draft') : rows;
}

/**
 * The Work Packs inside a date range (BPA-148). ASSUMPTION: the range narrows by the planned dates (a scheduled Work Pack is in when its planned start and end touch the range); a Work Pack with no schedule yet
 * (a Draft) has no dates to compare and stays in. With no range chosen nothing is narrowed.
 */
export function inRange(r: Row, range: { from: string; to: string } | null): boolean {
  if (!range || !r.plannedStartDate || !r.plannedEndDate) return true;
  return r.plannedStartDate <= range.to && r.plannedEndDate >= range.from;
}

/** The text of every cell of a row, for the search ("Search Work Packs" matches any cell). */
function cellsOf(r: Row): string[] {
  return [
    r.workpackNumber,
    r.projectRef,
    r.projectName ?? '',
    r.discipline ?? '',
    r.activityRef,
    r.drawingRef,
    r.departmentRef,
    r.status,
  ];
}

/**
 * BPA-72, BPA-146, BPA-148: the Work Packs list as docs/ui-prototype/10-Persona-PPC-tma.html draws it: the Projects picker on its own line, then a search, the Filter pill (Work Pack status) and the page's
 * tools (`tools`: Create Work Pack, Print Work Packs, Schedule), chips, and the table (Work Pack, Project, Discipline, Status, Estimate, Progress) with an eye per row and a pager of ten. The date range
 * comes from the page (`range`, see `inRange`). Every filter works on the one read, which holds only the Work Packs of the user's projects (BPA-79). There is no edit or delete here.
 */
export function WorkPackList({
  api,
  groups = [],
  range = null,
  tools,
}: {
  api: Api;
  groups?: string[];
  range?: { from: string; to: string } | null;
  tools?: ReactNode;
}) {
  // BPA-127: the Dashboard opens this list with a status or a project already chosen (router state)
  const from = useLocation().state as { status?: string; project?: string } | null;
  const [statuses, setStatuses] = useState<string[]>(from?.status ? [from.status] : []);
  const [picked, setPicked] = useState<string[] | null>(from?.project ? [from.project] : null); // null: all projects
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const read = useWorkPackList(api, {});
  const mine = useMyProjects(api);
  // BPA-148: the picker shows the project name (from the Work Pack rows) and, for Leadership only (the one group that may read it), the stage and health of the Project list
  const leadership = groups.includes('leadership');
  const projectRows = useQuery({
    queryKey: ['dashboard', 'projects'],
    queryFn: () => getDashboardProjects(api),
    enabled: leadership,
  });
  const info = useMemo(() => {
    const m: Record<string, ProjectInfo> = {};
    for (const r of read.data ?? []) if (r.projectName) m[r.projectRef] = { name: r.projectName };
    for (const p of projectRows.data?.rows ?? []) m[p.projectRef] = { name: p.name, stage: p.stage, health: p.health };
    return m;
  }, [read.data, projectRows.data]);

  const all = visibleWorkPacks(read.data ?? [], groups).filter((r) => inRange(r, range));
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
  const hasFilter = statuses.length > 0 || q !== '' || picked !== null || range !== null;
  const chips: FilterChip[] = [
    ...statuses.map((s) => ({ key: `status:${s}`, label: `Work Pack status: ${s}` })),
    ...(picked ?? []).map((p) => ({ key: `project:${p}`, label: `Project: ${p}` })), // BPA-129: a chip per chosen project
    ...(q ? [{ key: 'search', label: `Search: ${search.trim()}` }] : []), // a search of only spaces is no filter
  ];
  const removeChip = (key: string) => {
    setPage(0);
    if (key === 'search') setSearch('');
    else if (key.startsWith('project:')) {
      const left = (picked ?? []).filter((p) => `project:${p}` !== key);
      setPicked(left.length === 0 ? null : left);
    } else setStatuses((s) => s.filter((v) => `status:${v}` !== key));
  };
  const clearAll = () => {
    setStatuses([]);
    setSearch('');
    setPicked(null);
    setPage(0);
  };
  const selection: Selection = { status: statuses };
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);

  return (
    <section aria-label="Work Packs list" className="work-pack-list">
      <div className="list-picker">
        <ProjectPicker
          options={options}
          info={info}
          selected={selectedProjects}
          onChange={(next) => {
            setPicked(next.length === options.length ? null : next);
            setPage(0);
          }}
        />
      </div>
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
        {tools}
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
                columns={['Work Pack', 'Project', 'Discipline', 'Status', 'Estimate', 'Progress']}
                rows={shown.map((r) => ({
                  key: r.workpackNumber,
                  cells: [
                    <strong key="n">{r.workpackNumber}</strong>,
                    r.projectName ?? r.projectRef,
                    r.discipline ?? EMPTY,
                    <StatusPill key="s" status={r.status} />,
                    <span key="e" className="num-cell">
                      {r.estimatedHours == null ? EMPTY : `${Number(r.estimatedHours).toLocaleString('en-US')} h`}
                    </span>,
                    <span
                      key="p"
                      className="num-cell"
                      title={r.approvedWeekEnding ? `Latest Locked week: ${showDate(r.approvedWeekEnding)}` : undefined}
                    >
                      {`${Math.round(Number(r.approvedPct ?? 0))}%`}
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
