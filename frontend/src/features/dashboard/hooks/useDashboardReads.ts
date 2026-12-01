import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { mockApiClient, type MockApi } from '@/services/mockApiClient';
import type { Api } from '@/services/apiClient';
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

/** The reads of the dashboard sections. Each is its own query, so one failure shows in its section only (BPA-127; StateView). */
function useMockRead<T>(name: string, persona: string, read: (mock: MockApi, query: DashboardQuery) => Promise<T>) {
  const { from, to, projects, ready } = useDashboardFilters();
  const mock = useMemo(() => mockApiClient(), []);
  return useQuery({
    queryKey: ['dashboard', name, persona, from, to, projects],
    queryFn: () => read(mock, { from, to, project: projects }),
    enabled: ready && projects.length > 0 && from <= to, // an impossible range sends no read (the control shows its message)
  });
}

export const useDashboardWork = (persona: string) => useMockRead('work', persona, (m, q) => getDashboardWork(m, persona, q));
export const useDashboardManHours = (persona: string) =>
  useMockRead('man-hours', persona, (m, q) => getDashboardManHours(m, persona, q));
export const useDashboardManpower = (persona: string) =>
  useMockRead('manpower', persona, (m, q) => getDashboardManpower(m, persona, q));

export function useNotifications(api: Api, enabled = true) {
  return useQuery({ queryKey: ['notifications'], queryFn: () => listNotifications(api), enabled });
}
export const useDashboardTimeSheets = (persona: string) =>
  useMockRead('time-sheets', persona, (m, q) => getDashboardTimeSheets(m, persona, q));
export const useDashboardWorkPackHours = (persona: string) =>
  useMockRead('work-pack-hours', persona, (m, q) => getDashboardWorkPackHours(m, persona, q));
export const useDashboardWorkers = (persona: string) =>
  useMockRead('workers', persona, (m, q) => getDashboardWorkers(m, persona, q));

/** The Worker detail read (BPA-133). Its own query, keyed by the badge number only: a detail ignores the dates, the projects and the filters (U-D92). null = not found. */
export function useDashboardWorker(persona: string, badgeNo: string) {
  const mock = useMemo(() => mockApiClient(), []);
  return useQuery({
    queryKey: ['dashboard', 'worker', persona, badgeNo],
    queryFn: () => getDashboardWorker(mock, persona, badgeNo),
    enabled: badgeNo !== '',
  });
}

/** The Leadership Project list (BPA-131). Its own query: not narrowed by the dashboard filters. */
export function useDashboardProjects(persona: string) {
  const mock = useMemo(() => mockApiClient(), []);
  return useQuery({ queryKey: ['dashboard', 'projects', persona], queryFn: () => getDashboardProjects(mock, persona) });
}

/** One project on one page (BPA-131). Keyed by the project reference only: a detail ignores the dates, the projects and the filters (U-D92). null = not found. */
export function useDashboardProject(persona: string, projectRef: string) {
  const mock = useMemo(() => mockApiClient(), []);
  return useQuery({
    queryKey: ['dashboard', 'project', persona, projectRef],
    queryFn: () => getDashboardProject(mock, persona, projectRef),
    enabled: projectRef !== '',
  });
}
