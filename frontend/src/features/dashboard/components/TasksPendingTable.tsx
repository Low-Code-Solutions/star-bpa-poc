import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { SectionFilter, selectedCount, type FilterGroupDef, type Selection } from '@/components/common/SectionFilter';
import { PERSONAS } from '@/utils/personas';

export type PendingTaskRow = { projectRef: string; group: string; task: string; workpackNumber?: string; waitHours?: number };

/**
 * BPA-148 (Ahsan, 10 Dec 2026): the open tasks behind the Tasks pending figures as a table, oldest first, ten a page, with a View action that opens the task's Work Pack. The rows are the dashboard
 * read's `taskRows` (the user's projects only); BPA-148 (Ahsan, 18 Dec 2026): a search box (persona, task, Work Pack, project) and a Filter pill (Persona, Task, Project; client-side, the counts are of all the rows); a task has no due date, so there is no overdue column (Q9). A week at the Project Manager belongs to no Work Pack and has no View.
 */
export function TasksPendingTable({ rows }: { rows: PendingTaskRow[] }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Selection>({});
  const personaOf = (t: PendingTaskRow) => PERSONAS[t.group]?.name ?? t.group;
  const valuesOf = (pick: (t: PendingTaskRow) => string) => {
    const counts = new Map<string, number>();
    for (const t of rows) counts.set(pick(t), (counts.get(pick(t)) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([value, n]) => ({ value, count: String(n) }));
  };
  const groups: FilterGroupDef[] = [
    { key: 'persona', label: 'Persona', values: valuesOf(personaOf) },
    { key: 'task', label: 'Task', values: valuesOf((t) => t.task) },
    { key: 'project', label: 'Project', values: valuesOf((t) => t.projectRef) },
  ];
  const picks: Record<string, (t: PendingTaskRow) => string> = {
    persona: personaOf,
    task: (t) => t.task,
    project: (t) => t.projectRef,
  };
  const q = search.trim().toLowerCase();
  const matching = rows.filter(
    (t) =>
      (!q || [personaOf(t), t.task, t.workpackNumber ?? '', t.projectRef].some((c) => c.toLowerCase().includes(q))) &&
      Object.entries(selected).every(([key, values]) => values.length === 0 || values.includes(picks[key](t))),
  );
  const filtered = q !== '' || selectedCount(selected) > 0;
  const sorted = [...matching].sort((a, b) => (b.waitHours ?? -1) - (a.waitHours ?? -1));
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const at = Math.min(page, pages - 1);
  const shown = sorted.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  const tableRows: ListRow[] = shown.map((t, i) => ({
    key: `${t.group}/${t.task}/${t.workpackNumber ?? t.projectRef}/${at}-${i}`,
    cells: [
      personaOf(t),
      t.task,
      t.workpackNumber ?? '—',
      t.projectRef,
      t.waitHours === undefined ? '—' : `${Math.round(t.waitHours)} h`,
    ],
    action: t.workpackNumber ? (
      <span className="row-actions">
        <button
          type="button"
          className="row-action row-action--icon"
          aria-label={`View ${t.task} of ${t.workpackNumber}`}
          title="View"
          onClick={() => navigate(`/workpacks/${t.workpackNumber}`)}
        >
          <Icon name="eye" size={18} strokeWidth={1.8} />
        </button>
      </span>
    ) : undefined,
  }));
  return (
    <div className="bar-card">
      <div className="bar-card__title">Open tasks</div>
      <div className="paged-list__bar paged-list__bar--tools">
        <input
          type="search"
          aria-label="Search open tasks"
          placeholder="Search tasks"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <SectionFilter
          groups={groups}
          selected={selected}
          onToggle={(group, value) => {
            setSelected((cur) => {
              const now = cur[group] ?? [];
              return { ...cur, [group]: now.includes(value) ? now.filter((v) => v !== value) : [...now, value] };
            });
            setPage(0);
          }}
          onSelectAll={(group, values) => {
            setSelected((cur) => ({ ...cur, [group]: values }));
            setPage(0);
          }}
          onClear={() => {
            setSelected({});
            setPage(0);
          }}
        />
      </div>
      <ListTable
        label="Open tasks"
        columns={['Persona', 'Task', 'Work Pack', 'Project', 'Waiting']}
        rows={tableRows}
        empty={
          filtered ? 'Nothing matches your search or filters. Clear filters or search for something else.' : 'Nothing is waiting.'
        }
      />
      <Pager page={at} total={sorted.length} onChange={setPage} />
    </div>
  );
}
