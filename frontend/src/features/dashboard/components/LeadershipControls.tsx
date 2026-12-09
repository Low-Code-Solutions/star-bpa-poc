import { useMemo, useState } from 'react';
import { Icon } from '@/components/common/Icon';
import { useAuth } from '@/context/AuthContext';
import { isLeadership } from '@/features/navigation/navigation';
import { useBusinessDate } from '@/features/reference-data';
import { apiClient } from '@/services/apiClient';
import { useDashboardFilters } from '../DashboardFilters';
import { useDashboardProjects, useDashboardTimeSheets, useDashboardWork } from '../hooks/useDashboardReads';
import { WAIT_LIMIT_HOURS } from '../reports/attention';
import { quickPicks } from '../reports/dates';
import { notices } from '../reports/notices';
import { openWeek } from '../sections';
import { showDate } from '@/utils/dates';
import { DataDrawer } from './DataDrawer';
import { ExportDrawer } from './ExportDrawer';
import { FiltersDrawer } from './FiltersDrawer';

/** Is the signed-in user leadership-only: the header then carries the prototype's stage segment, quick picks and Notifications (BPA-118 PR 2). */
export function useIsLeadership(): boolean {
  const { me } = useAuth();
  return me ? isLeadership(me.groups) : false;
}

/** The five quick date picks of the prototype, set to the business date; the one that matches the range is pressed. */
export function QuickPicks() {
  const { from, to, setRange } = useDashboardFilters();
  const api = useMemo(() => apiClient(), []);
  const today = useBusinessDate(api);
  if (!today) {
    return null;
  }
  return (
    <div className="dash-pop__quick" role="group" aria-label="Quick date ranges">
      {quickPicks(today, openWeek(today)).map((q) => (
        <button key={q.label} type="button" aria-pressed={q.from === from && q.to === to} onClick={() => setRange(q.from, q.to)}>
          {q.label}
        </button>
      ))}
    </div>
  );
}

/** The stage segment of the prototype: "All stages" or "In Progress" (the projects whose stage is In Progress). Picking one sets the project selection. */
export function StageSegment() {
  const { projects, setProjects } = useDashboardFilters();
  const read = useDashboardProjects();
  const inProgress = (read.data?.rows ?? []).filter((p) => p.stage === 'In Progress').map((p) => p.projectRef);
  const only = projects.length > 0 && projects.length === inProgress.length && projects.every((p) => inProgress.includes(p));
  return (
    <div className="seg-tabs" role="group" aria-label="Stage">
      <button type="button" className="seg-tabs__tab" aria-pressed={!only} onClick={() => setProjects(null)}>
        All stages
      </button>
      <button type="button" className="seg-tabs__tab" aria-pressed={only} onClick={() => setProjects(inProgress)}>
        In Progress
      </button>
    </div>
  );
}

/** The Notifications of the Leadership top bar (the bell, top right, on every page; Ahsan 8 Dec 2026): a drawer of up to three derived lines (plan question 8). Leadership has no bell, stream or chat (ADR 0005), so nothing here is a stored notification. */
export function LeadershipNotifications() {
  const [open, setOpen] = useState(false);
  const work = useDashboardWork('');
  const sheets = useDashboardTimeSheets('');
  const api = useMemo(() => apiClient(), []);
  const today = useBusinessDate(api);
  const lines = notices({
    waitingOver48: (sheets.data?.rows ?? []).filter((r) => (r.waitingHours ?? 0) > WAIT_LIMIT_HOURS).length,
    reopened: work.data?.signals?.reopenedWeeks ?? [],
    lastWeekEnding: work.data?.progress?.lastWeekEnding,
    today: today ?? '',
  });
  return (
    <>
      <button
        type="button"
        className="topbar__icon bell__button"
        onClick={() => setOpen(true)}
        aria-label="Notifications"
        title="Notifications"
        aria-haspopup="dialog"
      >
        <Icon name="bell" />
      </button>
      {open ? (
        <DataDrawer
          kicker="Notifications"
          data={{
            title: 'Latest',
            rule: 'Worked out from the dashboard figures; nothing is stored.',
            head: ['When', 'Notification'],
            rows: lines.map((l) => [showDate(l.when), l.text]),
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** The Export button of the Leadership header; it opens the "Download a report" drawer (BPA-118 checkpoint 6). */
export function LeadershipExport() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="dash-pill" onClick={() => setOpen(true)}>
        Export
      </button>
      {open ? <ExportDrawer onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** The Filters button of the Leadership header, with the chips of what is picked (BPA-118 checkpoint 8). */
export function LeadershipFilters() {
  const [open, setOpen] = useState(false);
  const { attrs } = useDashboardFilters();
  const chips = [...attrs.facilityType.map((v) => `Facility Type: ${v}`), ...attrs.health.map((v) => `Project health: ${v}`)];
  return (
    <>
      <button type="button" className="dash-pill" onClick={() => setOpen(true)}>
        Filters
      </button>
      {chips.map((c) => (
        <span key={c} className="dash-chip">
          {c}
        </span>
      ))}
      {open ? <FiltersDrawer onClose={() => setOpen(false)} /> : null}
    </>
  );
}
