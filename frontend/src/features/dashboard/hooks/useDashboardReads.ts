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

/**
 * The man-hours read measured AT a Locked week (BPA-118 QA): from 2000-01-01 to the week ending, so the plan, the earned hours and the actual hours are all to the same date, as the project page's totals are.
 * The selected range may end in an open week whose plan is not earned yet; reading it would show a false gap. Waits for the week.
 */
export function useDashboardManHoursAt(weekEnding: string | undefined) {
  const { projects, ready } = useDashboardFilters();
  const api = useMemo(() => apiClient(), []);
  return useQuery({
    queryKey: ['dashboard', 'man-hours-at', weekEnding, projects],
    queryFn: () => getDashboardManHours(api, { from: '2000-01-01', to: weekEnding, project: projects }),
    enabled: ready && projects.length > 0 && weekEnding !== undefined,
  });
}

/** The seven days that end on a week-ending date (Friday to Thursday), as ISO dates. */
function weekOf(weekEnding: string) {
  const end = new Date(weekEnding + 'T00:00:00Z');
  const start = new Date(end.getTime() - 6 * 86_400_000);
  return { from: start.toISOString().slice(0, 10), to: weekEnding };
}

/**
 * BPA-148 (Ahsan, 10 Dec 2026): the Production Resource Utilization of the last Locked week, from the man-hours and manpower reads of that one week. Used when the selected dates hold no approved hours
 * (the open week of the demo clock has none), so the gauge shows the last week that has them instead of 0 %. Waits for the week.
 */
export function useUtilizationAt(weekEnding: string | undefined) {
  const { projects, ready } = useDashboardFilters();
  const api = useMemo(() => apiClient(), []);
  const enabled = ready && projects.length > 0 && weekEnding !== undefined;
  const range = weekEnding ? weekOf(weekEnding) : { from: '', to: '' };
  const hours = useQuery({
    queryKey: ['dashboard', 'man-hours-week', weekEnding, projects],
    queryFn: () => getDashboardManHours(api, { ...range, project: projects }),
    enabled,
  });
  const manpower = useQuery({
    queryKey: ['dashboard', 'manpower-week', weekEnding, projects],
    queryFn: () => getDashboardManpower(api, { ...range, project: projects }),
    enabled,
  });
  return { hours, manpower, range };
}

export function useNotifications(api: Api, enabled = true) {
  return useQuery({ queryKey: ['notifications'], queryFn: () => listNotifications(api), enabled });
}
export const useDashboardTimeSheets = (persona: string) =>
  useApiRead('time-sheets', persona, (a, q) => getDashboardTimeSheets(a, q));
export const useDashboardWorkPackHours = (persona: string) =>
  useApiRead('work-pack-hours', persona, (a, q) => getDashboardWorkPackHours(a, q));
/** The Work Pack hours read to date: from 2000-01-01 to a Locked week (estimate, earned and actual all to the same date, as useDashboardManHoursAt). Waits for the week. */
export function useDashboardWorkPackHoursAt(weekEnding: string | undefined) {
  const { projects, ready } = useDashboardFilters();
  const api = useMemo(() => apiClient(), []);
  return useQuery({
    queryKey: ['dashboard', 'work-pack-hours-at', weekEnding, projects],
    queryFn: () => getDashboardWorkPackHours(api, { from: '2000-01-01', to: weekEnding, project: projects }),
    enabled: ready && projects.length > 0 && weekEnding !== undefined,
  });
}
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
