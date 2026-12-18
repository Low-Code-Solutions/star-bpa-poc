import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ExportButton, RangePill, dataAsOf } from '@/components/common/ListHeaderTools';
import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { isoWeek } from '@/features/dashboard/reports/progress';
import { toCsv } from '@/features/dashboard/reports/csv';
import { openWeek } from '@/features/dashboard/sections';
import { markTasksSeen } from '@/features/live';
import { isLeadership } from '@/features/navigation/navigation';
import { useTrail } from '@/features/navigation/TrailContext';
import { useAssignmentFileEntries } from '@/features/assignment-files';
import { useBusinessDate } from '@/features/reference-data';
import { TaskList } from '@/features/tasks';
import type { TaskRow } from '@/features/tasks/components/TaskList/TaskList';
import { TaskHeaderContext, type TaskHeader } from '@/features/tasks/TaskHeaderContext';
import { useTasks } from '@/features/tasks/hooks/useTasks';
import type { Api } from '@/services/apiClient';
import { saveBlob } from '@/utils/download';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * My tasks (BPA-126; the template's "My tasks" screen): "<n> open · <n> waiting more than 48 h" and the task list. A task opens in place on this page and its title is the last
 * item of the breadcrumb (Dashboard › My tasks › <task>).
 */
export function MyTasksPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const [taskHeader, setTaskHeader] = useState<TaskHeader | null>(null); // the open task's own head (BPA-148)
  const query = useTasks(api);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null); // null: the open week is shown and nothing is narrowed (as the Work Packs page)
  const [shown, setShown] = useState<TaskRow[]>([]); // the rows the list's search, project and date filters leave: what the download writes
  const onRows = useCallback((rows: TaskRow[]) => setShown(rows), []);
  const today = useBusinessDate(api);
  const week = today ? openWeek(today) : undefined;
  useTrail([{ label: 'My tasks', to: '/tasks' }]);
  // BPA-147: opening My tasks marks the new tasks of the bell as seen, once (the bell is read again after it)
  const queryClient = useQueryClient();
  const marked = useRef(false);
  useEffect(() => {
    if (me && !isLeadership(me.groups) && !marked.current) {
      marked.current = true;
      void markTasksSeen(api).then(() => queryClient.invalidateQueries({ queryKey: ['bell'] }));
    }
  }, [api, me, queryClient]);
  // BPA-137: no count while the list loads or after it failed (never "0 open" for a list that was not read).
  const tasks = query.isError ? undefined : query.data;
  // BPA-146: the Production Team's Work Packs that wait for an assignment file are rows of the table, so they count as open, and an overdue one as waiting
  const files = useAssignmentFileEntries(api, me?.groups ?? []);
  const open = (tasks?.length ?? 0) + files.entries.length;
  const waiting =
    (tasks?.filter((t) => Date.now() - Date.parse(t.creationDate) > 2 * DAY_MS).length ?? 0) +
    files.entries.filter((f) => f.overdue).length;
  const exportRows = () => {
    const csv = toCsv(
      ['Task', 'Reference', 'Details', 'Project', 'Waiting', 'Date'],
      shown.map((r) => [r.name, r.reference, r.details, r.project, r.waiting, r.when]),
    );
    saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `my-tasks-${today ?? 'export'}.csv`);
  };
  return (
    <>
      <PageHeader
        title={taskHeader?.title ?? 'My tasks'}
        subtitle={
          taskHeader
            ? taskHeader.subtitle
            : tasks && !files.isPending
              ? `${open} open · ${waiting} waiting more than 48 h`
              : undefined
        }
        icon={taskHeader?.icon ?? 'tasks'}
        meta={taskHeader ? undefined : `Data as of ${dataAsOf()}${week ? ` · Week ${isoWeek(week.to)} open` : ''}`}
        actions={
          taskHeader ? undefined : (
            <>
              <RangePill range={range} fallback={week} onChange={setRange} />
              <ExportButton label="Download My tasks (CSV)" onClick={exportRows} disabled={shown.length === 0} />
            </>
          )
        }
      />
      <TaskHeaderContext.Provider value={setTaskHeader}>
        <TaskList api={api} groups={me?.groups ?? []} range={range} onRows={onRows} />
      </TaskHeaderContext.Provider>
    </>
  );
}
