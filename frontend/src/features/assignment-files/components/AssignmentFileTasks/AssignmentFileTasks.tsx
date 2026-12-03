import { useNavigate } from 'react-router';
import { Button } from '@/components/common/Button';
import { QueryStatus } from '@/components/common/StateView';
import { useBusinessDate } from '@/features/reference-data';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';

const GROUP = 'production-team';

/**
 * My tasks for the Production Team (BPA-146, decision of Ahsan, 3 Dec 2026): the scheduled Work Packs that wait for an assignment file, each with "Submit Worker assignment", which opens the Work Pack
 * on its "Assignment file" tab; one place for the upload. A mark "Overdue" shows when the planned start is before the business date (ASSUMPTION: the Stories give no overdue rule). There is no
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
  const waiting = (list.data ?? []).filter(
    (w) =>
      (w.status === 'Released' || w.status === 'In Progress') &&
      w.plannedStartDate &&
      (w.assignmentState == null || w.assignmentState === 'AwaitingFile'),
  );
  return (
    <section aria-label="Assignment files to submit" className="tasks">
      <h2>Assignment files to submit</h2>
      <QueryStatus query={list} isFailed={(d) => d === null} />
      {list.data && !list.isError ? (
        waiting.length === 0 ? (
          <p>No Work Pack is waiting for an assignment file</p>
        ) : (
          <ul className="register">
            {waiting.map((w) => {
              const overdue = today !== undefined && !!w.plannedStartDate && w.plannedStartDate < today;
              return (
                <li key={w.workpackNumber}>
                  <span className="register__number">{w.workpackNumber}</span> <span>{w.projectRef}</span>{' '}
                  <span>{`start ${showDate(w.plannedStartDate ?? undefined)}`}</span>
                  {overdue ? <span className="list-table__warn"> Overdue</span> : null}{' '}
                  <Button
                    aria-label={`Submit Worker assignment ${w.workpackNumber}`}
                    onClick={() => navigate(`/workpacks/${w.workpackNumber}`, { state: { tab: 'Assignment file' } })}
                  >
                    Submit Worker assignment
                  </Button>
                </li>
              );
            })}
          </ul>
        )
      ) : null}
    </section>
  );
}
