import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { PERSONAS } from '@/utils/personas';

export type PendingTaskRow = { projectRef: string; group: string; task: string; workpackNumber?: string; waitHours?: number };

/**
 * BPA-148 (Ahsan, 10 Dec 2026): the open tasks behind the Tasks pending figures as a table, oldest first, ten a page, with a View action that opens the task's Work Pack. The rows are the dashboard
 * read's `taskRows` (the user's projects only); a task has no due date, so there is no overdue column (Q9). A week at the Project Manager belongs to no Work Pack and has no View.
 */
export function TasksPendingTable({ rows }: { rows: PendingTaskRow[] }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const sorted = [...rows].sort((a, b) => (b.waitHours ?? -1) - (a.waitHours ?? -1));
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const at = Math.min(page, pages - 1);
  const shown = sorted.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  const tableRows: ListRow[] = shown.map((t, i) => ({
    key: `${t.group}/${t.task}/${t.workpackNumber ?? t.projectRef}/${at}-${i}`,
    cells: [
      PERSONAS[t.group]?.name ?? t.group,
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
      <ListTable
        label="Open tasks"
        columns={['Persona', 'Task', 'Work Pack', 'Project', 'Waiting']}
        rows={tableRows}
        empty="Nothing is waiting."
      />
      <Pager page={at} total={sorted.length} onChange={setPage} />
    </div>
  );
}
