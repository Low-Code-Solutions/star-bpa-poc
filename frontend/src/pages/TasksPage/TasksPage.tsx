import { useAuth } from '@/context/AuthContext';
import { TaskList } from '@/features/tasks';
import { MyVarianceAlerts } from '@/features/progress/components/MyVarianceAlerts';
import type { Api } from '@/services/apiClient';

/**
/**
 * The portal's start page: the session user's tasks and their variance alerts. The Worker assignment file upload left in BPA-146: it is the form of the Assignments page (Work Packs ›
 * Assignments); the Workpack prints list left in BPA-146 too (the print is a tab of the Work Pack detail).
 */
export function TasksPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const groups = me?.groups ?? [];
  return (
    <>
      <TaskList api={api} groups={groups} />
      <MyVarianceAlerts api={api} groups={groups} />
    </>
  );
}
