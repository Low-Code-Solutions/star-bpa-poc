import type { Api } from '@/services/apiClient';
import { ReadRefused } from '@/components/common/StateView';
import type { Notification } from '@/types/api';
import type {
  DashboardManHours,
  DashboardManpower,
  DashboardQuery,
  DashboardTimeSheets,
  DashboardProject,
  DashboardProjects,
  DashboardWork,
  DashboardWorker,
  DashboardWorkPackHours,
  DashboardWorkers,
} from '../dashboard.types';

// Every dashboard read is the real backend, through `apiClient` (BPA-118 checkpoint 2 built the two project reads; WireMock and `/mock` are no longer used by the portal).

/** A real read (BPA-140 on): the session cookie, no persona header; a failed call throws and the section shows "Try again". */
async function readApi<T>(call: () => Promise<{ data?: T; response: Response }>, what: string): Promise<T> {
  const { data, response } = await call();
  if (!response.ok || !data) {
    // A 4xx is an answer (no project of this user, a refused date): the section shows "not enough data", not the red error.
    throw response.status >= 400 && response.status < 500
      ? new ReadRefused(response.status, what)
      : new Error(`${what} could not be read (${response.status})`);
  }
  return data;
}

/** GET /api/v1/me/dashboard/work (BPA-140, real): the waiting cards, the history figures and the Tasks pending rows. */
export function getDashboardWork(api: Api, query: DashboardQuery): Promise<DashboardWork> {
  return readApi(() => api.GET('/api/v1/me/dashboard/work', { params: { query } }), 'The work figures');
}

/** GET /api/v1/me/dashboard/man-hours (BPA-140, real). */
export function getDashboardManHours(api: Api, query: DashboardQuery): Promise<DashboardManHours> {
  return readApi(() => api.GET('/api/v1/me/dashboard/man-hours', { params: { query } }), 'The man-hours');
}

/** GET /api/v1/me/dashboard/manpower (BPA-141, real). */
export function getDashboardManpower(api: Api, query: DashboardQuery): Promise<DashboardManpower> {
  return readApi(() => api.GET('/api/v1/me/dashboard/manpower', { params: { query } }), 'The manpower');
}

/** GET /api/v1/me/notifications (BPA-16, BPA-74): the user's notices; a failed call throws. */
export async function listNotifications(api: Api): Promise<Notification[]> {
  const { data, response } = await api.GET('/api/v1/me/notifications');
  if (!response.ok) {
    throw new Error(`The notifications could not be read (${response.status})`);
  }
  return Array.isArray(data) ? data : [];
}

/** GET /api/v1/me/dashboard/time-sheets (BPA-142, real): the time sheet lines of the Time sheets block with their stage and Yard Supervisor (BPA-130). */
export function getDashboardTimeSheets(api: Api, query: DashboardQuery): Promise<DashboardTimeSheets> {
  return readApi(() => api.GET('/api/v1/me/dashboard/time-sheets', { params: { query } }), 'The time sheets');
}

/** GET /api/v1/me/dashboard/work-pack-hours (BPA-140, real): the Work Packs of the Man-hours table with their phases and hours. */
export function getDashboardWorkPackHours(api: Api, query: DashboardQuery): Promise<DashboardWorkPackHours> {
  return readApi(() => api.GET('/api/v1/me/dashboard/work-pack-hours', { params: { query } }), 'The Work Pack hours');
}

/** GET /api/v1/me/dashboard/workers (BPA-141, real): the Workers of the Manpower table, each with the number of Work Packs. */
export function getDashboardWorkers(api: Api, query: DashboardQuery): Promise<DashboardWorkers> {
  return readApi(() => api.GET('/api/v1/me/dashboard/workers', { params: { query } }), 'The workers');
}

/**
 * GET /api/v1/me/dashboard/workers/{badgeNo} (BPA-141, real): one Worker's detail. It takes the badge number only: a detail ignores the dates, the projects and the section filters (U-D92).
 * 404 (no such Worker) and 403 (no hours in the user's projects) are both "no Worker of yours": null. A wrong group never gets here (the route is guarded, the backend answers 403 to it too).
 */
export async function getDashboardWorker(api: Api, badgeNo: string): Promise<DashboardWorker | null> {
  const { data, response } = await api.GET('/api/v1/me/dashboard/workers/{badgeNo}', { params: { path: { badgeNo } } });
  if (response.status === 404 || response.status === 403) {
    return null;
  }
  if (!response.ok || !data) {
    throw new Error(`The worker could not be read (${response.status})`);
  }
  return data;
}

/** GET /api/v1/me/dashboard/projects (BPA-143, real): the Leadership Project list, scoped to the user's projects. No filters: the list is not narrowed by the dashboard selection. */
export function getDashboardProjects(api: Api): Promise<DashboardProjects> {
  return readApi(() => api.GET('/api/v1/me/dashboard/projects'), 'The projects');
}

/**
 * GET /api/v1/me/dashboard/projects/{projectRef} (BPA-143, real): one project on one page. The read takes the project reference only: a detail page ignores the dates, the projects and the filters
 * (U-D92). 403 (not the user's project, or no such project: the backend does not say which) is "Project not found": null.
 */
export async function getDashboardProject(api: Api, projectRef: string): Promise<DashboardProject | null> {
  const { data, response } = await api.GET('/api/v1/me/dashboard/projects/{projectRef}', { params: { path: { projectRef } } });
  if (response.status === 403 || response.status === 404) {
    return null;
  }
  if (!response.ok || !data) {
    throw new Error(`The project could not be read (${response.status})`);
  }
  return data;
}
