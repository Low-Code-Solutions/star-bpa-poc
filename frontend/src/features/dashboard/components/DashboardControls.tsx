import { useState } from 'react';
import { showDate } from '@/utils/dates';
import { useDashboardFilters } from '../DashboardFilters';
import { LeadershipExport, LeadershipFilters, QuickPicks, StageSegment, useIsLeadership } from './LeadershipControls';

const DAY = 86_400_000;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/**
 * The date range and the project picker of the dashboard (docs/ui-prototype: the header's "Dates" and "Projects" pills; BPA-127 sc.2 and sc.3). The range filters the work dates of the figures
 * that need it; "Clear" in the picker selects no project, which replaces every section by "No project selected" (see DashboardPage).
 */
export function DashboardControls() {
  const filters = useDashboardFilters();
  const leadership = useIsLeadership(); // BPA-118 PR 2: its stage segment, quick picks and Notifications (docs/ui-prototype/02-Leadership-dashboard.html)
  const [open, setOpen] = useState<'dates' | 'projects' | null>(null);
  const toggle = (which: 'dates' | 'projects') => setOpen((o) => (o === which ? null : which));
  const { from, to, projects, allProjects } = filters;
  const summary =
    projects.length === allProjects.length ? `All (${allProjects.length})` : `${projects.length} of ${allProjects.length}`;
  const [projectQuery, setProjectQuery] = useState('');
  const shownProjects = allProjects.filter((p) => p.toLowerCase().includes(projectQuery.trim().toLowerCase()));
  const dateError = from > to ? 'From date must not be after To date' : '';

  return (
    <div className="dash-controls">
      {leadership ? <StageSegment /> : null}
      <div className="dash-pop">
        <button type="button" className="dash-pill" aria-expanded={open === 'dates'} onClick={() => toggle('dates')}>
          {`Dates: ${from ? showDate(from) : '…'} – ${to ? showDate(to) : '…'}`}
        </button>
        {open === 'dates' ? (
          <div role="dialog" aria-label="Date range" className="dash-pop__panel">
            <label>
              From
              <input type="date" value={from} onChange={(e) => e.target.value && filters.setRange(e.target.value, to)} />
            </label>
            <label>
              To
              <input type="date" value={to} onChange={(e) => e.target.value && filters.setRange(from, e.target.value)} />
            </label>
            {dateError ? <p role="alert">{dateError}</p> : null}
            {leadership ? (
              <QuickPicks />
            ) : (
              <div className="dash-pop__quick">
                <button type="button" className="button" onClick={() => filters.setRange(shift(from, -7), shift(to, -7))}>
                  Previous week
                </button>
                <button type="button" className="button" onClick={() => filters.setRange(shift(from, 7), shift(to, 7))}>
                  Next week
                </button>
                <button type="button" className="button" onClick={() => filters.setRange(shift(to, -27), to)}>
                  Last 4 weeks
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
      <div className="dash-pop">
        <button type="button" className="dash-pill" aria-expanded={open === 'projects'} onClick={() => toggle('projects')}>
          {`Projects: ${summary}`}
        </button>
        {open === 'projects' ? (
          <div role="dialog" aria-label="Projects" className="dash-pop__panel dash-pop__panel--projects">
            <input
              type="search"
              className="dash-pop__search"
              aria-label="Search projects"
              placeholder="Search projects"
              value={projectQuery}
              onChange={(e) => setProjectQuery(e.target.value)}
            />
            <div className="dash-pop__quick">
              <button type="button" className="button" onClick={() => filters.setProjects(null)}>
                Select all
              </button>
              <button type="button" className="button" onClick={() => filters.setProjects([])}>
                Clear
              </button>
              <span className="dash-pop__count">{`${projects.length} of ${allProjects.length} selected`}</span>
            </div>
            <div className="dash-pop__list">
              {shownProjects.length === 0 ? <span className="section-panel__sub">No project matches</span> : null}
              {shownProjects.map((p) => (
                <label key={p} className="dash-pop__check">
                  <input
                    type="checkbox"
                    checked={projects.includes(p)}
                    onChange={(e) => filters.setProjects(e.target.checked ? [...projects, p] : projects.filter((x) => x !== p))}
                  />
                  {p}
                </label>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {leadership ? <LeadershipFilters /> : null}
      {leadership ? <LeadershipExport /> : null}
    </div>
  );
}
