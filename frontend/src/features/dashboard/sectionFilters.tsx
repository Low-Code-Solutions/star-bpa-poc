import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { selectedCount, type Selection } from '@/components/common/SectionFilter';

/**
 * The section filters of the dashboard and the Time sheets page (BPA-130): one selection per section id, **client-side only** (SOR Notes; not in the URL, no storage). The provider sits in the
 * layout, so a selection survives navigating to another screen and back in the session and is lost on a reload and on logout (the layout unmounts). A section reads only its own id, so its pill
 * changes that section only; Man-hours and Man-hours by phase share the id "manHours" (the templates' `mh` and `ph` both use the Phase filter).
 */
export type SectionId = 'projects' | 'manHours' | 'manpower' | 'timeSheets';

type Store = {
  sets: Record<string, Selection>;
  toggle: (section: SectionId, group: string, value: string) => void;
  selectAll: (section: SectionId, group: string, values: string[]) => void;
  clear: (section: SectionId) => void;
};

const SectionFiltersContext = createContext<Store | null>(null);

export function SectionFiltersProvider({ children }: { children: ReactNode }) {
  const [sets, setSets] = useState<Record<string, Selection>>({});
  const toggle = useCallback((section: SectionId, group: string, value: string) => {
    setSets((all) => {
      const current = all[section]?.[group] ?? [];
      const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
      return { ...all, [section]: { ...(all[section] ?? {}), [group]: next } };
    });
  }, []);
  const selectAll = useCallback((section: SectionId, group: string, values: string[]) => {
    setSets((all) => ({ ...all, [section]: { ...(all[section] ?? {}), [group]: values } }));
  }, []);
  const clear = useCallback((section: SectionId) => {
    setSets((all) => ({ ...all, [section]: {} }));
  }, []);
  const store = useMemo(() => ({ sets, toggle, selectAll, clear }), [sets, toggle, selectAll, clear]);
  return <SectionFiltersContext.Provider value={store}>{children}</SectionFiltersContext.Provider>;
}

/** The selection of one section and what changes it. */
export function useSectionFilter(section: SectionId) {
  const store = useContext(SectionFiltersContext);
  if (!store) {
    throw new Error('useSectionFilter needs a SectionFiltersProvider');
  }
  const selected: Selection = store.sets[section] ?? {};
  return {
    selected,
    count: selectedCount(selected),
    toggle: (group: string, value: string) => store.toggle(section, group, value),
    selectAll: (group: string, values: string[]) => store.selectAll(section, group, values),
    clear: () => store.clear(section),
  };
}
