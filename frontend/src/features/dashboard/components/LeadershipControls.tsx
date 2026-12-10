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

/** The stages other than In Progress that a project can have (the demo data and the prototype); a stage the read holds that is not listed is offered too. */
const OTHER_STAGES = ['Quotation', 'Confirmed', 'Budgeted', 'Final Billing', 'Closed'];

/**
 * The stage segment of the prototype: "All stages", "In Progress" and an "Other stage…" list (Quotation, Confirmed, Budgeted, Final Billing, Closed). Picking one sets the project selection to the
 * projects of that stage (BPA-148, Ahsan, 10 Dec 2026: the list had no options).
 */
export function StageSegment() {
  const { projects, setProjects } = useDashboardFilters();
  const read = useDashboardProjects();
  const rows = read.data?.rows ?? [];
  const refsOf = (stage: string) => rows.filter((p) => p.stage === stage).map((p) => p.projectRef);
  const isOnly = (refs: string[]) =>
    projects.length > 0 && projects.length === refs.length && projects.every((p) => refs.includes(p));
  const inProgress = refsOf('In Progress');
  const only = isOnly(inProgress);
  const others = [
    ...OTHER_STAGES,
    ...new Set(rows.map((p) => p.stage).filter((st) => st !== 'In Progress' && !OTHER_STAGES.includes(st))),
  ];
  const otherPicked = others.find((st) => isOnly(refsOf(st)) && refsOf(st).length > 0) ?? '';
  return (
    <div className="seg-tabs seg-tabs--stage" role="group" aria-label="Stage">
      <button type="button" className="seg-tabs__tab" aria-pressed={!only && !otherPicked} onClick={() => setProjects(null)}>
        All stages
      </button>
      <button type="button" className="seg-tabs__tab" aria-pressed={only} onClick={() => setProjects(inProgress)}>
        In Progress
      </button>
      <select
        className="seg-tabs__select"
        aria-label="Other stage"
        value={otherPicked}
        onChange={(e) => (e.target.value ? setProjects(refsOf(e.target.value)) : setProjects(null))}
      >
        <option value="">Other stage…</option>
        {others.map((st) => (
          <option key={st} value={st} disabled={refsOf(st).length === 0}>
            {`${st} (${refsOf(st).length})`}
          </option>
        ))}
      </select>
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
  const chips = [
    ...attrs.facilityType.map((v) => `Facility Type: ${v}`),
    ...attrs.health.map((v) => `Project health: ${v}`),
    ...attrs.yardConstruction.map((v) => `Yard Construction: ${v}`),
  ];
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
