import { useQuery } from '@tanstack/react-query';
import type { Api } from '@/services/apiClient';
import { readTasks } from '../services/taskService';

/** The task list with the status of the read (['tasks', 'read']); a completion refetches it through the ['tasks'] prefix (BPA-126). */
export function useTasksRead(api: Api, enabled = true) {
  return useQuery({ queryKey: ['tasks', 'read'], queryFn: () => readTasks(api), enabled });
}
