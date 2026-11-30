import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { useTrail } from '@/features/navigation/TrailContext';
import { TaskList } from '@/features/tasks';
import { useTasks } from '@/features/tasks/hooks/useTasks';
import type { Api } from '@/services/apiClient';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * My tasks (BPA-126; the template's "My tasks" screen): "<n> open · <n> waiting more than 48 h" and the task list. A task opens in place on this page and its title is the last
 * item of the breadcrumb (Dashboard › My tasks › <task>).
 */
export function MyTasksPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const query = useTasks(api);
  useTrail([{ label: 'My tasks', to: '/tasks' }]);
  // BPA-137: no count while the list loads or after it failed (never "0 open" for a list that was not read).
  const tasks = query.isError ? undefined : query.data;
  const waiting = tasks?.filter((t) => Date.now() - Date.parse(t.creationDate) > 2 * DAY_MS).length ?? 0;
  return (
    <>
      <PageHeader
        title="My tasks"
        subtitle={tasks ? `${tasks.length} open · ${waiting} waiting more than 48 h` : undefined}
        icon="tasks"
      />
      <TaskList api={api} groups={me?.groups ?? []} />
    </>
  );
}
