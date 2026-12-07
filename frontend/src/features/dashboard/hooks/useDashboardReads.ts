import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, type Api } from '@/services/apiClient';
import type { DashboardQuery } from '../dashboard.types';
import { useDashboardFilters } from '../DashboardFilters';
import {
  getDashboardManHours,
  getDashboardManpower,
  getDashboardTimeSheets,
  getDashboardProject,
  getDashboardProjects,
  getDashboardWork,
  getDashboardWorker,
  getDashboardWorkPackHours,
  getDashboardWorkers,
  listNotifications,
} from '../services/dashboardService';

/** A real read (BPA-140 on): the same filters and key, the real client. The persona stays in the key so a login as another persona reads again. */
function useApiRead<T>(name: string, persona: string, read: (api: Api, query: DashboardQuery) => Promise<T>) {
  const { from, to, projects, ready } = useDashboardFilters();
  const api = useMemo(() => apiClient(), []);
  return useQuery({
    queryKey: ['dashboard', name, persona, from, to, projects],
    queryFn: () => read(api, { from, to, project: projects }),
    enabled: ready && projects.length > 0 && from <= to, // an impossible range sends no read (the control shows its message)
  });
}

export const useDashboardWork = (persona: string) => useApiRead('work', persona, (a, q) => getDashboardWork(a, q));
export const useDashboardManHours = (persona: string) => useApiRead('man-hours', persona, (a, q) => getDashboardManHours(a, q));
export const useDashboardManpower = (persona: string) => useApiRead('manpower', persona, (a, q) => getDashboardManpower(a, q));

export function useNotifications(api: Api, enabled = true) {
  return useQuery({ queryKey: ['notifications'], queryFn: () => listNotifications(api), enabled });
}
export const useDashboardTimeSheets = (persona: string) =>
  useApiRead('time-sheets', persona, (a, q) => getDashboardTimeSheets(a, q));
export const useDashboardWorkPackHours = (persona: string) =>
  useApiRead('work-pack-hours', persona, (a, q) => getDashboardWorkPackHours(a, q));
export const useDashboardWorkers = (persona: string) => useApiRead('workers', persona, (a, q) => getDashboardWorkers(a, q));

/** The Worker detail read (BPA-133). Its own query, keyed by the badge number only: a detail ignores the dates, the projects and the filters (U-D92). null = not found. */
export function useDashboardWorker(persona: string, badgeNo: string) {
  const api = useMemo(() => apiClient(), []);
  return useQuery({
    queryKey: ['dashboard', 'worker', persona, badgeNo],
    queryFn: () => getDashboardWorker(api, badgeNo),
    enabled: badgeNo !== '',
  });
}

/** The Leadership Project list (BPA-143, real). Its own query: not narrowed by the dashboard filters. The cache is cleared on login and logout, so the key holds no user. */
export function useDashboardProjects() {
  const api = useMemo(() => apiClient(), []);
  return useQuery({ queryKey: ['dashboard', 'projects'], queryFn: () => getDashboardProjects(api) });
}

/** One project on one page (BPA-143, real). Keyed by the project reference only: a detail ignores the dates, the projects and the filters (U-D92). null = not found (403 or 404). */
export function useDashboardProject(projectRef: string) {
  const api = useMemo(() => apiClient(), []);
  return useQuery({
    queryKey: ['dashboard', 'project', projectRef],
    queryFn: () => getDashboardProject(api, projectRef),
    enabled: projectRef !== '',
  });
}
