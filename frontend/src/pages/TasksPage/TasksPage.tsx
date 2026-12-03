import { useAuth } from '@/context/AuthContext';
import { AssignmentFileUpload } from '@/features/assignment-files';
import { TaskList } from '@/features/tasks';
import { MyVarianceAlerts } from '@/features/progress/components/MyVarianceAlerts';
import type { Api } from '@/services/apiClient';

/**
 * The portal's start page: the session user's tasks, and for the groups that may use it the Worker assignment file upload (BPA-12). The Workpack prints list left in BPA-146: the print of a
 * Work Pack is a tab of its detail.
 */
export function TasksPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const groups = me?.groups ?? [];
  return (
    <>
      <TaskList api={api} groups={groups} />
      <MyVarianceAlerts api={api} groups={groups} />
      <AssignmentFileUpload api={api} groups={groups} />
    </>
  );
}
