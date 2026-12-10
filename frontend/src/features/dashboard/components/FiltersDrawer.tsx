import { useEffect, useRef, useState } from 'react';
import { useDashboardFilters, type FilterAttrs } from '../DashboardFilters';
import { useDashboardProjects } from '../hooks/useDashboardReads';
import { matchingProjects } from '../reports/projectFilters';

const GROUPS: { key: keyof FilterAttrs; label: string }[] = [
  { key: 'facilityType', label: 'Facility Type' },
  { key: 'health', label: 'Project health' },
];

/**
 * The Filters drawer of the Leadership header (BPA-118 checkpoint 8; docs/ui-prototype/02-Leadership-dashboard.html, the global drawer): Facility Type, Project health and Yard Construction, with a count
 * on each option, "Clear all" and "Done". The prototype's "Contract" group is dropped (plan question 6). Yard Construction is shown disabled: no source names a project's yard construction (plan question
 * 10). ASSUMPTION: the options are the values the projects hold, not the prototype's fixed lists. The groups of the Work, People, Status and Tasks sections stay the section filters that already exist.
 */
export function FiltersDrawer({ onClose }: { onClose: () => void }) {
  const filters = useDashboardFilters();
  const read = useDashboardProjects();
  const rows = (read.data?.rows ?? []).filter((p) => filters.allProjects.includes(p.projectRef));
  const [draft, setDraft] = useState<FilterAttrs>(filters.attrs);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus();
    return () => opener?.focus();
  }, []);
  const valuesOf = (key: keyof FilterAttrs) =>
    [
      ...new Set(rows.map((p) => (key === 'facilityType' ? p.facilityType : p.health)).filter((v): v is string => Boolean(v))),
    ].sort();
  const count = (key: keyof FilterAttrs, value: string) =>
    rows.filter((p) => (key === 'facilityType' ? p.facilityType : p.health) === value).length;
  const toggle = (key: keyof FilterAttrs, value: string, on: boolean) =>
    setDraft({ ...draft, [key]: on ? [...draft[key], value] : draft[key].filter((v) => v !== value) });
  const done = () => {
    if (JSON.stringify(draft) !== JSON.stringify(filters.attrs)) {
      filters.setAttrs(draft, matchingProjects(rows, draft)); // an untouched drawer leaves a hand-picked selection alone
    }
    onClose();
  };
  return (
    <>
      <button type="button" className="data-drawer-backdrop" aria-hidden="true" tabIndex={-1} onClick={onClose} />
      <div
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-label="Filters"
        tabIndex={-1}
        className="data-drawer"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <div className="data-drawer__head">
          <div>
            <span className="data-drawer__kicker">Filters</span>
            <h2>Filters</h2>
          </div>
          <button type="button" className="data-drawer__x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        {GROUPS.map((g) => (
          <fieldset key={g.key} aria-label={g.label} className="filters-group">
            <legend>{g.label}</legend>
            <div className="filters-options">
              {valuesOf(g.key).map((v) => (
                <label key={v} className="dash-pop__check filters-opt">
                  <input
                    type="checkbox"
                    checked={draft[g.key].includes(v)}
                    onChange={(e) => toggle(g.key, v, e.target.checked)}
                  />
                  {`${v} (${count(g.key, v)})`}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <fieldset disabled aria-label="Yard Construction" className="filters-group">
          <legend>Yard Construction</legend>
          <span className="section-panel__sub">No source names a project&apos;s yard construction.</span>
        </fieldset>
        <div className="filters-foot">
          <button type="button" className="button" onClick={() => setDraft({ facilityType: [], health: [] })}>
            Clear all
          </button>
          <button type="button" className="button button--primary" onClick={done}>
            Done
          </button>
        </div>
      </div>
    </>
  );
}
