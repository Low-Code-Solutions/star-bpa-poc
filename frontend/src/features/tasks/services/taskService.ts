import type { Api } from '@/services/apiClient';
import type { CompleteResult, Task, TaskSummary } from '../tasks.types';

// The backend task API (09 S14, ADR 0004; BPA-26). React never calls Camunda.

/** GET /api/v1/tasks: the session user's open tasks. A failed call throws, so the query is in error and the page shows the error state, never an empty list (BPA-137). */
export async function listTasks(api: Api): Promise<TaskSummary[]> {
  const { data, response } = await api.GET('/api/v1/tasks');
  if (!response.ok) {
    throw new Error(`The task list could not be read (${response.status})`);
  }
  return Array.isArray(data) ? data : [];
}

/** GET /api/v1/tasks/{key}: the task with its read-allow-listed variables and validationMessages. */
export async function getTask(api: Api, taskKey: string): Promise<Task | null> {
  const { data } = await api.GET('/api/v1/tasks/{taskKey}', { params: { path: { taskKey } } });
  return data ?? null;
}

/** POST /api/v1/tasks/{key}/complete. The backend checks group, allow-list and state (403, 400, 409) and adds completedBy. */
export async function completeTask(api: Api, taskKey: string, variables: Record<string, unknown>): Promise<CompleteResult> {
  const { error, response } = await api.POST('/api/v1/tasks/{taskKey}/complete', {
    params: { path: { taskKey } },
    body: { variables },
  });
  if (response.ok) {
    return { ok: true };
  }
  return { ok: false, status: response.status, detail: (error as { detail?: string } | undefined)?.detail };
}

/** The result of a page-level read of the task list: the tasks, or the status when the backend refused it (BPA-126: a 403 shows the access page). */
export type TasksRead = { ok: true; tasks: TaskSummary[] } | { ok: false; status: number };

/** GET /api/v1/tasks with its status, for the pages that must tell a refusal from an empty list. */
export async function readTasks(api: Api): Promise<TasksRead> {
  try {
    const { data, response } = await api.GET('/api/v1/tasks');
    if (!response.ok) {
      return { ok: false, status: response.status };
    }
    return { ok: true, tasks: Array.isArray(data) ? data : [] };
  } catch {
    return { ok: false, status: 0 };
  }
}
