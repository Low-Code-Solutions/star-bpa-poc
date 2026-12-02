import type { MockApi } from '@/services/mockApiClient';
import { MOCK_ENABLED } from '@/services/mockApiClient';
import type { Api } from '@/services/apiClient';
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

/** Where each read comes from: the real backend ('api') or WireMock ('mock', drawn as "Demo data"). One table, so step 2 swaps a read by changing one word. */
export const SOURCES = {
  work: 'api',
  manHours: 'api',
  manpower: 'mock',
  timeSheets: 'mock',
  workPackHours: 'api',
  workers: 'mock',
  worker: 'mock',
  projects: 'mock',
  project: 'mock',
} as const;

/** A real read (BPA-140 on): the session cookie, no persona header; a failed call throws and the section shows "Try again". */
async function readApi<T>(call: () => Promise<{ data?: T; response: Response }>, what: string): Promise<T> {
  const { data, response } = await call();
  if (!response.ok || !data) {
    throw new Error(`${what} could not be read (${response.status})`);
  }
  return data;
}

async function read<T>(call: () => Promise<{ data?: T; response: Response }>, what: string): Promise<T> {
  if (!MOCK_ENABLED) {
    throw new Error('The demo data is switched off');
  }
  const { data, response } = await call();
  if (!response.ok || !data) {
    throw new Error(`${what} could not be read (${response.status})`);
  }
  return data;
}

const headers = (persona: string) => ({ 'X-Persona': persona });

/** GET /api/v1/me/dashboard/work (BPA-140, real): the waiting cards, the history figures and the Tasks pending rows. */
export function getDashboardWork(api: Api, query: DashboardQuery): Promise<DashboardWork> {
  return readApi(() => api.GET('/api/v1/me/dashboard/work', { params: { query } }), 'The work figures');
}

/** GET /api/v1/me/dashboard/man-hours (BPA-140, real). */
export function getDashboardManHours(api: Api, query: DashboardQuery): Promise<DashboardManHours> {
  return readApi(() => api.GET('/api/v1/me/dashboard/man-hours', { params: { query } }), 'The man-hours');
}

/** GET /api/v1/me/dashboard/manpower (draft). */
export function getDashboardManpower(mock: MockApi, persona: string, query: DashboardQuery): Promise<DashboardManpower> {
  return read(() => mock.GET('/api/v1/me/dashboard/manpower', { params: { query }, headers: headers(persona) }), 'The manpower');
}

/** GET /api/v1/me/notifications (BPA-16, BPA-74): the user's notices; a failed call throws. */
export async function listNotifications(api: Api): Promise<Notification[]> {
  const { data, response } = await api.GET('/api/v1/me/notifications');
  if (!response.ok) {
    throw new Error(`The notifications could not be read (${response.status})`);
  }
  return Array.isArray(data) ? data : [];
}

/** GET /api/v1/me/dashboard/time-sheets (draft, demo): the time sheets of the Time sheets block with their Yard Supervisor, status and phase (BPA-130). */
export function getDashboardTimeSheets(mock: MockApi, persona: string, query: DashboardQuery): Promise<DashboardTimeSheets> {
  return read(
    () => mock.GET('/api/v1/me/dashboard/time-sheets', { params: { query }, headers: headers(persona) }),
    'The time sheets',
  );
}

/** GET /api/v1/me/dashboard/work-pack-hours (BPA-140, real): the Work Packs of the Man-hours table with their phases and hours. */
export function getDashboardWorkPackHours(api: Api, query: DashboardQuery): Promise<DashboardWorkPackHours> {
  return readApi(() => api.GET('/api/v1/me/dashboard/work-pack-hours', { params: { query } }), 'The Work Pack hours');
}

/** GET /api/v1/me/dashboard/workers (draft, demo): the Workers of the Manpower table, each with the number of Work Packs (BPA-136). */
export function getDashboardWorkers(mock: MockApi, persona: string, query: DashboardQuery): Promise<DashboardWorkers> {
  return read(() => mock.GET('/api/v1/me/dashboard/workers', { params: { query }, headers: headers(persona) }), 'The workers');
}

/** GET /api/v1/me/dashboard/worker?badgeNo= (draft, demo): one Worker's detail (BPA-133). The read takes the badge number only: a detail ignores the dates, the projects and the section filters (U-D92). A 404 is "Worker not found". */
export async function getDashboardWorker(mock: MockApi, persona: string, badgeNo: string): Promise<DashboardWorker | null> {
  if (!MOCK_ENABLED) {
    throw new Error('The demo data is switched off');
  }
  const { data, response } = await mock.GET('/api/v1/me/dashboard/worker', {
    params: { query: { badgeNo } },
    headers: headers(persona),
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok || !data) {
    throw new Error(`The worker could not be read (${response.status})`);
  }
  return data;
}

/** GET /api/v1/me/dashboard/projects (draft, demo): the Leadership Project list (BPA-131). No filters: the list is not narrowed by the dashboard selection. */
export function getDashboardProjects(mock: MockApi, persona: string): Promise<DashboardProjects> {
  return read(
    () => mock.GET('/api/v1/me/dashboard/projects', { params: { query: {} }, headers: headers(persona) }),
    'The projects',
  );
}

/** GET /api/v1/me/dashboard/project?projectRef= (draft, demo): one project on one page (BPA-131). The read takes the project reference only: a detail page ignores the dates, the projects and the filters (U-D92). A 404 is "Project not found". */
export async function getDashboardProject(mock: MockApi, persona: string, projectRef: string): Promise<DashboardProject | null> {
  if (!MOCK_ENABLED) {
    throw new Error('The demo data is switched off');
  }
  const { data, response } = await mock.GET('/api/v1/me/dashboard/project', {
    params: { query: { projectRef } },
    headers: headers(persona),
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok || !data) {
    throw new Error(`The project could not be read (${response.status})`);
  }
  return data;
}
