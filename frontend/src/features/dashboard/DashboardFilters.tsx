import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useBusinessDate } from '@/features/reference-data';
import { useMyProjects } from '@/features/projects';
import type { Api } from '@/services/apiClient';
import { openWeek } from './sections';

/**
 * The dashboard's date range and project selection (BPA-127 sc.2 and sc.3; ASSUMPTION for the default range: the open week of the business date). The project selection starts as all of
 * the user's projects; "Clear" selects none, which replaces every section by "No project selected".
 */
/** The picks of the Leadership header Filters drawer (BPA-118 checkpoint 8). They narrow the project selection; picking projects by hand or by stage clears them. */
export type FilterAttrs = { facilityType: string[]; health: string[]; yardConstruction: string[] };

export type Filters = {
  from: string;
  to: string;
  allProjects: string[];
  projects: string[];
  setRange: (from: string, to: string) => void;
  setProjects: (projects: string[] | null) => void;
  attrs: FilterAttrs;
  setAttrs: (attrs: FilterAttrs, projects: string[] | null) => void;
  ready: boolean;
};

const FiltersContext = createContext<Filters | null>(null);

export function DashboardFiltersProvider({ api, children }: { api: Api; children: ReactNode }) {
  const today = useBusinessDate(api);
  const mine = useMyProjects(api);
  const [range, setRangeState] = useState<{ from: string; to: string } | null>(null);
  const [picked, setPicked] = useState<string[] | null>(null); // null = all the user's projects
  const [attrs, setAttrsState] = useState<FilterAttrs>({ facilityType: [], health: [], yardConstruction: [] });
  const allProjects = useMemo(() => (mine.data ?? []).map((p) => p.projectRef), [mine.data]);
  const week = today ? openWeek(today) : null;
  const effective = range ?? week;
  const value: Filters = {
    from: effective?.from ?? '',
    to: effective?.to ?? '',
    allProjects,
    projects: picked ?? allProjects,
    setRange: (from, to) => setRangeState({ from, to }),
    setProjects: (projects) => {
      setAttrsState({ facilityType: [], health: [], yardConstruction: [] });
      setPicked(projects);
    },
    attrs,
    setAttrs: (next, projects) => {
      setAttrsState(next);
      setPicked(projects);
    },
    ready: effective !== null && mine.data !== undefined,
  };
  return <FiltersContext.Provider value={value}>{children}</FiltersContext.Provider>;
}

export function useDashboardFilters(): Filters {
  const value = useContext(FiltersContext);
  if (!value) {
    throw new Error('useDashboardFilters needs a DashboardFiltersProvider');
  }
  return value;
}
