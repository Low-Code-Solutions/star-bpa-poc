import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { QueryStatus } from '@/components/common/StateView';
import { useBusinessDate } from '@/features/reference-data';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';

const GROUP = 'production-team';

/**
 * My tasks for the Production Team (BPA-146, decision of Ahsan, 3 Dec 2026): the scheduled Work Packs that wait for an assignment file, each with "Submit Worker assignment", which opens the Work Pack
 * on its "Assignment file" tab; one place for the upload. The Status reads "Overdue" (warning colour) when the planned start is before the business date (ASSUMPTION: the Stories give no overdue rule). There is no
 * Camunda user task for the file (BPA-12, D58: the process waits for the file's message), so these entries are read from the Work Pack list, which holds the user's projects only (BPA-79), not from
 * the task API. A Work Pack waits for a file when it is Released or In Progress, has a planned start and no assignment state or "AwaitingFile".
 */
export function AssignmentFileTasks({ api, groups }: { api: Api; groups: string[] }) {
  if (!groups.includes(GROUP)) {
    return null;
  }
  return <Entries api={api} />;
}

function Entries({ api }: { api: Api }) {
  const list = useWorkPackList(api, {});
  const today = useBusinessDate(api);
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const waiting = (list.data ?? []).filter(
    (w) =>
      (w.status === 'Released' || w.status === 'In Progress') &&
      w.plannedStartDate &&
      (w.assignmentState == null || w.assignmentState === 'AwaitingFile'),
  );
  const at = Math.min(page, Math.max(0, Math.ceil(waiting.length / PAGE_SIZE) - 1));
  const rows: ListRow[] = waiting.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE).map((w) => {
    const overdue = today !== undefined && !!w.plannedStartDate && w.plannedStartDate < today;
    return {
      key: w.workpackNumber,
      cells: [
        w.workpackNumber,
        w.projectRef,
        showDate(w.plannedStartDate ?? undefined),
        overdue ? (
          <span key="s" className="list-table__warn">
            Overdue
          </span>
        ) : (
          'Waiting for file'
        ),
      ],
      action: (
        <button
          type="button"
          className="row-action row-action--icon"
          aria-label={`Submit Worker assignment ${w.workpackNumber}`}
          title="Submit Worker assignment"
          onClick={() => navigate(`/workpacks/${w.workpackNumber}`, { state: { tab: 'Assignment file' } })}
        >
          <Icon name="upload" size={18} strokeWidth={1.8} />
        </button>
      ),
    };
  });
  return (
    <section aria-label="Assignment files to submit" className="tasks">
      <h2>Assignment files to submit</h2>
      <QueryStatus query={list} isFailed={(d) => d === null} />
      {list.data && !list.isError ? (
        waiting.length === 0 ? (
          <p>No Work Pack is waiting for an assignment file</p>
        ) : (
          <>
            <ListTable
              label="Assignment files to submit"
              columns={['Work Pack', 'Project', 'Start', 'Status']}
              rows={rows}
              empty=""
            />
            <Pager page={at} total={waiting.length} onChange={setPage} />
          </>
        )
      ) : null}
    </section>
  );
}
