import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { markTasksSeen } from '@/features/live';
import { isLeadership } from '@/features/navigation/navigation';
import { useTrail } from '@/features/navigation/TrailContext';
import { useAssignmentFileEntries } from '@/features/assignment-files';
import { TaskList } from '@/features/tasks';
import { TaskHeaderContext, type TaskHeader } from '@/features/tasks/TaskHeaderContext';
import { useTasks } from '@/features/tasks/hooks/useTasks';
import type { Api } from '@/services/apiClient';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * My tasks (BPA-126; the template's "My tasks" screen): "<n> open · <n> waiting more than 48 h" and the task list. A task opens in place on this page and its title is the last
 * item of the breadcrumb (Dashboard › My tasks › <task>).
 */
export function MyTasksPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const [taskHeader, setTaskHeader] = useState<TaskHeader | null>(null); // the open task's own head (BPA-148)
  const query = useTasks(api);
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
      />
      <TaskHeaderContext.Provider value={setTaskHeader}>
        <TaskList api={api} groups={me?.groups ?? []} />
      </TaskHeaderContext.Provider>
    </>
  );
}
