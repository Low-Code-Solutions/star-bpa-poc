import { useState } from 'react';
import { ButterflyList } from '@/components/common/BarList';
import { DonutCard, type DonutRow } from '@/components/common/DonutCard';
import { HeatTable } from '@/components/common/HeatTable';
import { KpiTile } from '@/components/common/KpiTile';
import { SectionPanel } from '@/components/common/SectionPanel';
import { SegmentedTabs } from '@/components/common/SegmentedTabs';
import { QueryStatus } from '@/components/common/StateView';
import { useDashboardFilters } from '../DashboardFilters';
import {
  useDashboardManHours,
  useDashboardManHoursAt,
  useDashboardManpower,
  useDashboardProjects,
  useDashboardWork,
  useDashboardWorkPackHours,
} from '../hooks/useDashboardReads';
import { countBy, valueBy } from '../reports/groups';
import { tasksHeat } from '../reports/heat';
import { isoWeek, leadershipSummary, progressFigures, utilization } from '../reports/progress';

/**
 * The Leadership sections that differ from the persona ones (BPA-118 checkpoint 3; docs/ui-prototype/02-Leadership-dashboard.html): Summary, Progress to date with its Production Resource
 * Utilization, Projects & Work Packs, Tasks pending and Manpower. Where is work waiting?, Man-hours and Man-hours by phase are the persona sections. Every figure comes from a real read and is
 * worked out by the pure functions in `../reports`; the rules are ASSUMPTIONs of the prototype. The leadership reads take no persona, so the hooks are given none.
 */
const NONE = '';
const num = new Intl.NumberFormat('en-US');
const hours = (n: number) => `${num.format(Math.round(n))} h`;
const COLORS = ['#289cc1', '#b88a00', '#8e6cc9', '#2e9a5e', '#d64545', '#4e79c7', '#98a2b3'];

/**
 * The figures of the progress block, shared by Summary and Progress to date. Estimate, plan, earned and actual are all read AT the last Locked week (`man-hours` from the start to that week), the
 * way the project page states them, so they are comparable; `d` is the read of the selected dates (it feeds the utilization only). With no Locked week nothing is stated.
 */
function useProgress() {
  const hoursRead = useDashboardManHours(NONE);
  const workRead = useDashboardWork(NONE);
  const d = hoursRead.data;
  const lastWeekEnding = workRead.data?.progress?.lastWeekEnding;
  const atWeek = useDashboardManHoursAt(lastWeekEnding);
  const at = atWeek.data;
  const figures = progressFigures({
    estimated: at?.estimatedHours ?? d?.estimatedHours ?? 0,
    plan: at?.planHours,
    earned: at?.earnedHours,
    actual: at?.actualHours,
  });
  const ready = Boolean(d && workRead.data && (lastWeekEnding === undefined || at));
  return { hoursRead, workRead, atWeek, d, at, lastWeekEnding, figures, ready };
}

/** 1 Summary: the rule-based sentence (the first of the prototype's three). */
export function LeadershipSummary() {
  const { hoursRead, lastWeekEnding, figures, ready } = useProgress();
  const stated = figures.verdict !== undefined && lastWeekEnding !== undefined;
  const sentence = leadershipSummary({
    week: stated ? isoWeek(lastWeekEnding) : undefined,
    behindPoints: stated ? figures.behindPoints : undefined,
    actualVsEarnedPct: figures.actualVsEarnedPct,
  });
  return (
    <SectionPanel id="h-sum" title="Summary" icon="tasks">
      <QueryStatus query={hoursRead} cards={1} />
      {ready ? <p className="section-panel__sub">{sentence}</p> : null}
    </SectionPanel>
  );
}

/** 4 Progress to date: earned against plan and estimate, the verdict and the utilization gauge. */
export function LeadershipProgress() {
  const { hoursRead, d, at, figures, ready } = useProgress();
  const manpower = useDashboardManpower(NONE);
  const filters = useDashboardFilters();
  const util = d
    ? utilization({ approvedHours: d.actualHours ?? 0, workers: manpower.data?.workers ?? 0, from: filters.from, to: filters.to })
    : undefined;
  const bad = figures.behindPoints > 0;
  const m = at ?? d; // the figures at the Locked week (the selected dates when none is locked)
  return (
    <SectionPanel
      id="h-pg"
      title="Progress to date"
      subtitle="Estimated, plan, earned and approved actual hours to the last locked week; utilization in the selected dates."
      icon="chart"
    >
      <QueryStatus query={hoursRead} cards={1} />
      {ready && m ? (
        <div className="lp-grid">
          <div className="progress-card">
            <div className="progress-card__row">
              <strong>{figures.earnedPct !== undefined ? `${figures.earnedPct}%` : '–'}</strong>
              <span
                className="progress-bars"
                role="img"
                aria-label={`Earned ${hours(m.earnedHours ?? 0)}, plan ${hours(m.planHours ?? 0)}, actual ${hours(m.actualHours ?? 0)} of ${hours(m.estimatedHours)} estimated`}
              >
                <span className="progress-bars__earned" style={{ width: `${figures.bars.earned}%` }} />
                <span className="progress-bars__actual" style={{ width: `${figures.bars.actual}%` }} />
                <span className="progress-bars__plan" style={{ left: `calc(${figures.bars.plan}% - 1px)` }} />
              </span>
            </div>
            {figures.verdict ? (
              <span className={bad ? 'pill pill--bad' : 'pill pill--good'}>{figures.verdict}</span>
            ) : (
              <span className="pill">No locked week yet</span>
            )}
            <div className="kpi-grid">
              <KpiTile label="Estimated" dot="#d0d5dd" value={hours(m.estimatedHours)} sub="Released Work Packs" />
              <KpiTile label="Plan (P6)" dot="#101828" value={m.planHours !== undefined ? hours(m.planHours) : 'No plan data'} />
              <KpiTile label="Earned" dot="#2e9a5e" value={m.earnedHours !== undefined ? hours(m.earnedHours) : '–'} />
              <KpiTile
                label="Actual"
                dot="#289cc1"
                value={hours(m.actualHours ?? 0)}
                sub={
                  figures.actualVsEarnedPct !== undefined
                    ? `${figures.actualVsEarnedPct > 0 ? '+' : ''}${figures.actualVsEarnedPct}% vs earned`
                    : undefined
                }
              />
            </div>
          </div>
          <div className="progress-card">
            <strong>Production Resource Utilization</strong>
            <div className="progress-card__row">
              <div
                role="img"
                aria-label={`Utilization ${util !== undefined ? `${util}%` : '—'}`}
                className="gauge"
                style={{
                  background: `conic-gradient(#289cc1 0 ${(util ?? 0) * 3.6}deg, #e4e7ec ${(util ?? 0) * 3.6}deg 360deg)`,
                }}
              >
                <div className="gauge__hole">{util !== undefined ? `${util}%` : '—'}</div>
              </div>
              <span>{`${manpower.data?.workers ?? 0} workers`}</span>
            </div>
            <span className="section-panel__sub">Approved hours ÷ (workers × 60 h × weeks).</span>
          </div>
        </div>
      ) : null}
    </SectionPanel>
  );
}

const PROJECT_VIEWS = ['Stage', 'Health', 'Facility Type'] as const;
const WP_METRICS = ['Count', 'Estimated', 'Earned', 'Actual'] as const;

/** 5 Projects & Work Packs: the projects donut (by Stage, Health or Facility Type; no Yard, no source links a project to a yard) and the Work Packs donut (by project, for four measures). */
export function LeadershipProjects() {
  const projects = useDashboardProjects();
  const packs = useDashboardWorkPackHours(NONE);
  const { projects: selected } = useDashboardFilters();
  const [view, setView] = useState<(typeof PROJECT_VIEWS)[number]>('Stage');
  const [metric, setMetric] = useState<(typeof WP_METRICS)[number]>('Count');
  const rows = (projects.data?.rows ?? []).filter((p) => selected.includes(p.projectRef));
  const shares = countBy(rows, (p) => (view === 'Stage' ? p.stage : view === 'Health' ? p.health : p.facilityType));
  const projectRows: DonutRow[] = shares.map((s, i) => ({
    label: s.label,
    value: String(s.count),
    share: s.count,
    color: COLORS[i % COLORS.length],
  }));
  const wp = packs.data?.rows ?? [];
  const pick = (r: (typeof wp)[number]) =>
    metric === 'Count' ? 1 : metric === 'Estimated' ? r.estimatedHours : metric === 'Earned' ? r.earnedHours : r.actualHours;
  const wpShares = valueBy(wp, (r) => r.projectRef, pick);
  const wpTotal = wpShares.reduce((s, x) => s + x.count, 0);
  const wpRows: DonutRow[] = wpShares.map((s, i) => ({
    label: s.label,
    value: metric === 'Count' ? String(s.count) : hours(s.count),
    share: s.count,
    color: COLORS[i % COLORS.length],
  }));
  return (
    <SectionPanel id="h-pw" title="Projects & Work Packs" icon="folder">
      <QueryStatus query={projects} cards={1} />
      <div className="lp-grid">
        <div className="bar-card">
          <div className="bar-card__title">Projects</div>
          <SegmentedTabs label="Group projects by" options={PROJECT_VIEWS} value={view} onChange={setView} />
          {projects.data ? (
            <DonutCard total={rows.length} unit="projects" alt={`${rows.length} projects by ${view}`} rows={projectRows} />
          ) : null}
        </div>
        <div className="bar-card">
          <div className="bar-card__title">Work Packs</div>
          <SegmentedTabs label="Measure Work Packs by" options={WP_METRICS} value={metric} onChange={setMetric} />
          {packs.data ? (
            <DonutCard
              total={Math.round(wpTotal)}
              unit={metric === 'Count' ? 'Work Packs' : 'h'}
              alt={`${metric} of Work Packs by project`}
              rows={wpRows}
            />
          ) : null}
        </div>
      </div>
    </SectionPanel>
  );
}

/** 6 Tasks pending: a heat table of the role cards by Work Pack status. No "overdue": no task carries a due date (plan question 9). */
export function LeadershipTasksPending() {
  const work = useDashboardWork(NONE);
  const heat = work.data ? tasksHeat(work.data.statuses) : undefined;
  return (
    <SectionPanel id="h-dp" title="Tasks pending" subtitle="Open work by role and Work Pack status." icon="tasks">
      <QueryStatus query={work} />
      {heat ? (
        <HeatTable
          label="Tasks pending by role and status"
          first="Role · task"
          columns={heat.columns}
          rows={heat.rows}
          empty="Nothing is waiting."
        />
      ) : null}
    </SectionPanel>
  );
}

const MANPOWER_VIEWS = ['Position', 'Employee Type'] as const;

/** 9 Manpower: by Position (Direct Hire against Rental) or by Employee Type. Yard Supervisor and Department views need fields the reads do not carry yet (checkpoint 4). */
export function LeadershipManpower() {
  const read = useDashboardManpower(NONE);
  const [view, setView] = useState<(typeof MANPOWER_VIEWS)[number]>('Position');
  const d = read.data;
  return (
    <SectionPanel id="h-mp" title="Manpower" subtitle="Workers who booked hours in the selected dates." icon="user">
      <QueryStatus query={read} cards={1} />
      {d ? (
        <>
          <div className="kpi-grid">
            <KpiTile label="Workers with hours" dot="#289cc1" value={String(d.workers)} sub="In the selected projects" />
            <KpiTile
              label="On leave"
              dot="#d64545"
              value={d.onLeave !== undefined ? String(d.onLeave) : '–'}
              sub="In the selected dates"
            />
          </div>
          <SegmentedTabs label="View by" options={MANPOWER_VIEWS} value={view} onChange={setView} />
          {view === 'Position' ? (
            <ButterflyList rows={(d.positions ?? []).map((p) => ({ label: p.position, left: p.directHire, right: p.rental }))} />
          ) : (
            <DonutCard
              total={d.workers}
              unit="workers"
              alt={`${d.workers} workers by Employee Type`}
              rows={[
                { label: 'Direct Hire', value: String(d.directHire), share: d.directHire, color: COLORS[0] },
                { label: 'Rental', value: String(d.rental), share: d.rental, color: COLORS[1] },
              ]}
            />
          )}
        </>
      ) : null}
    </SectionPanel>
  );
}
