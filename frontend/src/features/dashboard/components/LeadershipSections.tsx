import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ButterflyList } from '@/components/common/BarList';
import { DonutCard, type DonutRow } from '@/components/common/DonutCard';
import { Pager } from '@/components/common/Pager';
import { HeatTable } from '@/components/common/HeatTable';
import { KpiTile } from '@/components/common/KpiTile';
import { SectionPanel } from '@/components/common/SectionPanel';
import { PERSONAS } from '@/utils/personas';
import { QueryStatus } from '@/components/common/StateView';
import { useDashboardFilters } from '../DashboardFilters';
import {
  useDashboardManHours,
  useDashboardManHoursAt,
  useDashboardManpower,
  useDashboardProjects,
  useDashboardTimeSheets,
  useDashboardWork,
  useDashboardWorkPackHoursAt,
  useDashboardWorkers,
  useUtilizationAt,
} from '../hooks/useDashboardReads';
import { WAIT_LIMIT_HOURS } from '../reports/attention';
import { countBy, splitBy } from '../reports/groups';
import { openTasksHeat } from '../reports/heat';
import { isoWeek, leadershipSummary, progressFigures, utilization, utilizationUsesSelectedDates } from '../reports/progress';
import { readinessGroups, STATUS_COLORS, STATUS_SORTS, statusShare, type StatusSort } from '../reports/workpacks';
import { DataDrawer, type DrawerData } from './DataDrawer';
import { OpenTasksCard, OpenTasksHeat } from './OpenTasksCard';
import { TasksPendingTable } from './TasksPendingTable';
import { useRequiredVsAvailable } from './LeadershipAttention';
import { PALETTE, SERIES } from '@/styles/palette';

/**
 * The Leadership sections that differ from the persona ones (BPA-118 checkpoint 3; docs/ui-prototype/02-Leadership-dashboard.html): Summary, Progress to date with its Production Resource
 * Utilization, Projects & Work Packs, Tasks pending and Manpower. Where is work waiting?, Man-hours and Man-hours by phase are the persona sections. Every figure comes from a real read and is
 * worked out by the pure functions in `../reports`; the rules are ASSUMPTIONs of the prototype. The leadership reads take no persona, so the hooks are given none.
 */
const NONE = '';
const num = new Intl.NumberFormat('en-US');
export const hours = (n: number) => `${num.format(Math.round(n))} h`;
const COLORS = SERIES;

/**
 * The figures of the progress block, shared by Summary and Progress to date. Estimate, plan, earned and actual are all read AT the last Locked week (`man-hours` from the start to that week), the
 * way the project page states them, so they are comparable; `d` is the read of the selected dates (it feeds the utilization only). With no Locked week nothing is stated.
 */
export function useProgress() {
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

/** 1 Summary: the rule-based sentences of the prototype (progress, returned time sheets, hours waiting over 48 h). */
/** The status bars page this many projects at a time (123 projects made one very long list). */
const SHARE_PAGE_SIZE = 10;

export function LeadershipSummary() {
  const { hoursRead, lastWeekEnding, figures, ready } = useProgress();
  const sheets = useDashboardTimeSheets(NONE);
  const projects = useDashboardProjects();
  const { projects: selected } = useDashboardFilters();
  const stated = figures.verdict !== undefined && lastWeekEnding !== undefined;
  const rows = sheets.data?.rows ?? [];
  const waiting = rows
    .filter((r) => (r.waitingHours ?? 0) > WAIT_LIMIT_HOURS)
    .sort((a, b) => (b.waitingHours ?? 0) - (a.waitingHours ?? 0));
  const mine = (projects.data?.rows ?? []).filter((p) => selected.includes(p.projectRef));
  const behind = mine.filter((p) => (p.deltaHours ?? 0) < 0).sort((a, b) => (a.deltaHours ?? 0) - (b.deltaHours ?? 0));
  const sentence = leadershipSummary({
    week: stated ? isoWeek(lastWeekEnding) : undefined,
    behindPoints: stated ? figures.behindPoints : undefined,
    actualVsEarnedPct: figures.actualVsEarnedPct,
    projectName: mine.length === 1 ? mine[0].name : undefined,
    furthestBehind: behind.slice(0, 2).map((p) => p.name),
    returned: sheets.data ? rows.filter((r) => r.status === 'Returned').length : undefined,
    waiting: sheets.data ? { count: waiting.length, longestStage: waiting[0]?.status.replace('With ', '') } : undefined,
  });
  return (
    <SectionPanel id="h-sum" title="Summary" icon="tasks">
      <QueryStatus query={hoursRead} cards={1} />
      {ready && !sheets.isLoading ? <p className="section-panel__sub">{sentence}</p> : null}
    </SectionPanel>
  );
}

const pctOf = (part: number | undefined, whole: number) =>
  part !== undefined && whole > 0 ? `${Math.round((part / whole) * 100)}% of estimate` : undefined;

/**
 * 4 Progress to date, as the prototype draws it (BPA-148, Ahsan, 10 Dec 2026): the share earned and its verdict, the earned bar with the plan tick above the thinner actual bar, the four figures with their share of
 * the estimate, and the Production Resource Utilization ring with its workers and rule. The basis line says which weeks the figures are from. The ring uses the selected dates; when they hold no approved hours
 * (the open week of the demo clock) it uses the last Locked week, and says so.
 */
export function LeadershipProgress() {
  const { hoursRead, d, at, lastWeekEnding, figures, ready } = useProgress();
  const manpower = useDashboardManpower(NONE);
  const lastWeek = useUtilizationAt(lastWeekEnding);
  const filters = useDashboardFilters();
  const own = d
    ? utilization({ approvedHours: d.actualHours ?? 0, workers: manpower.data?.workers ?? 0, from: filters.from, to: filters.to })
    : undefined;
  const useOwn = own !== undefined && utilizationUsesSelectedDates(d?.actualHours ?? 0, filters.from, lastWeekEnding);
  const fallback =
    lastWeek.hours.data && lastWeek.manpower.data
      ? utilization({
          approvedHours: lastWeek.hours.data.actualHours ?? 0,
          workers: lastWeek.manpower.data.workers ?? 0,
          from: lastWeek.range.from,
          to: lastWeek.range.to,
        })
      : undefined;
  const util = useOwn ? own : (fallback ?? own);
  const workers = useOwn ? (manpower.data?.workers ?? 0) : (lastWeek.manpower.data?.workers ?? manpower.data?.workers ?? 0);
  const week = lastWeekEnding ? isoWeek(lastWeekEnding) : undefined;
  const basis = !useOwn && fallback !== undefined && week !== undefined ? `Week ${week}` : 'the selected dates';
  const bad = figures.behindPoints > 0;
  const m = at ?? d; // the figures at the Locked week (the selected dates when none is locked)
  const estimated = m?.estimatedHours ?? 0;
  return (
    <SectionPanel
      id="h-pg"
      title="Progress to date"
      icon="chart"
      actions={
        <span className="section-panel__basis">
          {week !== undefined
            ? `Earned and plan to locked Week ${week} · actual approved hours to date`
            : 'No locked week yet · actual approved hours to date'}
        </span>
      }
    >
      <QueryStatus query={hoursRead} cards={1} />
      {ready && m ? (
        <div className="pg-grid">
          <div className="pg-card">
            <div className="pg-card__top">
              <strong className="pg-card__pct">{figures.earnedPct !== undefined ? `${figures.earnedPct}%` : '–'}</strong>
              <span>of estimated man-hours earned</span>
            </div>
            {figures.verdict ? (
              <span className={bad ? 'pill pill--bad pg-card__verdict' : 'pill pill--good pg-card__verdict'}>
                {figures.verdict}
              </span>
            ) : (
              <span className="pill pg-card__verdict">No locked week yet</span>
            )}
            <div
              className="pg-bars"
              role="img"
              aria-label={`Earned ${hours(m.earnedHours ?? 0)}, plan ${hours(m.planHours ?? 0)}, actual ${hours(m.actualHours ?? 0)} of ${hours(m.estimatedHours)} estimated`}
            >
              <span className="pg-bars__track">
                <span className="pg-bars__earned" style={{ width: `${figures.bars.earned}%` }} />
                <span className="pg-bars__plan" title="Plan" style={{ left: `calc(${figures.bars.plan}% - 1px)` }} />
              </span>
              <span className="pg-bars__track pg-bars__track--thin">
                <span className="pg-bars__actual" style={{ width: `${figures.bars.actual}%` }} />
              </span>
              <span className="pg-bars__scale">
                <span>0 h</span>
                <span>{`${hours(m.estimatedHours)} estimated`}</span>
              </span>
            </div>
            <div className="kpi-grid">
              <KpiTile label="Estimated" dot="#e4e7ec" value={hours(m.estimatedHours)} sub="Released Work Packs" />
              <KpiTile
                label="Plan (P6)"
                dot={PALETTE.text}
                value={m.planHours !== undefined ? hours(m.planHours) : 'No plan data'}
                sub={pctOf(m.planHours, estimated)}
              />
              <KpiTile
                label="Earned"
                dot="#2e9a5e"
                value={m.earnedHours !== undefined ? hours(m.earnedHours) : '–'}
                sub={pctOf(m.earnedHours, estimated)}
              />
              <KpiTile
                label="Actual"
                dot={PALETTE.primary}
                value={hours(m.actualHours ?? 0)}
                tone={(figures.actualVsEarnedPct ?? 0) > 0 ? 'bad' : 'neutral'}
                sub={
                  figures.actualVsEarnedPct !== undefined
                    ? `${figures.actualVsEarnedPct > 0 ? '+' : ''}${figures.actualVsEarnedPct}% vs earned`
                    : undefined
                }
              />
            </div>
          </div>
          <div className="pg-card">
            <strong className="pg-card__title">Production Resource Utilization</strong>
            <div className="pg-util">
              <div
                role="img"
                aria-label={`Utilization ${util !== undefined ? `${util}%` : '—'}`}
                className="gauge gauge--ring"
                style={{
                  background: `conic-gradient(${PALETTE.primary} 0 ${(util ?? 0) * 3.6}deg, #e4e7ec ${(util ?? 0) * 3.6}deg 360deg)`,
                }}
              >
                <div className="gauge__hole">{util !== undefined ? `${util}%` : '—'}</div>
              </div>
            </div>
            <div className="pg-util__lines">
              <span>
                <strong>{num.format(workers)}</strong> workers with approved hours
              </span>
              <span>Approved hours ÷ available hours</span>
              <span>Based on a 6-day working week</span>
              <span className="pg-util__basis">{`Approved hours of ${basis}`}</span>
            </div>
          </div>
        </div>
      ) : null}
    </SectionPanel>
  );
}

const PROJECT_VIEWS = ['Stage', 'Health', 'Facility Type', 'Yard Construction'] as const;
const PROJECT_VIEW_LABEL: Record<(typeof PROJECT_VIEWS)[number], string> = {
  Stage: 'Project stage',
  Health: 'Project health',
  'Facility Type': 'Facility Type',
  'Yard Construction': 'Yard Construction',
};
const WP_METRICS = ['Number of Work Packs', 'Estimated man-hours', 'Earned man-hours', 'Actual man-hours'] as const;
const STATUS_ORDER = ['Draft', 'Released', 'In Progress', 'Completed'] as const;
const READINESS_PILL: Record<string, string> = {
  'Ready to release': '#fdf1c7',
  'Waiting for materials': '#dfeafb',
  'Waiting for drawing (IFC)': '#dfe6f7',
  'Waiting for revision notice': '#dcf3e5',
};
const READINESS_DOT: Record<string, string> = {
  'Ready to release': '#b88a00',
  'Waiting for materials': '#4e8fdc',
  'Waiting for drawing (IFC)': '#4e6fc7',
  'Waiting for revision notice': '#2e9a5e',
};
/** 123 000 h reads "123k h", 59 800 h "59.8k h" (three significant figures). */
function heldHours(h: number): string {
  return h >= 1000 ? `${Number((h / 1000).toPrecision(3))}k h` : `${Math.round(h)} h`;
}
const SORT_LINE: Record<StatusSort, string> = {
  size: 'most Work Packs',
  draft: 'most Draft',
  done: 'least completed',
  behind: 'most behind plan',
};

/** A ring with its total and unit in the middle (the conic-gradient of DonutCard, without the row list). */
function DonutRing({ total, unit, alt, stops }: { total: number; unit: string; alt: string; stops: DonutRow[] }) {
  const sum = stops.reduce((t, r) => t + r.share, 0);
  let at = 0;
  const parts = stops
    .filter((r) => r.share > 0)
    .map((r) => {
      const from = (at / sum) * 100;
      at += r.share;
      return `${r.color} ${from}% ${(at / sum) * 100}%`;
    });
  return (
    <div
      role="img"
      aria-label={alt}
      className="pw-ring"
      style={{ background: sum > 0 ? `conic-gradient(${parts.join(', ')})` : 'conic-gradient(var(--border) 0 100%)' }}
    >
      <div className="pw-ring__hole">
        <strong>{total.toLocaleString('en-US')}</strong>
        <span>{unit}</span>
      </div>
    </div>
  );
}

/** 5 Projects & Work Packs: the projects donut (by Stage, Health or Facility Type; no Yard, no source links a project to a yard) and the Work Packs donut (by project, for four measures). */
export function LeadershipProjects() {
  const projects = useDashboardProjects();
  const { projects: selected } = useDashboardFilters();
  const [view, setView] = useState<(typeof PROJECT_VIEWS)[number]>('Stage');
  const [metric, setMetric] = useState<(typeof WP_METRICS)[number]>('Number of Work Packs');
  const rows = (projects.data?.rows ?? []).filter((p) => selected.includes(p.projectRef));
  const shares = countBy(rows, (p) =>
    view === 'Stage' ? p.stage : view === 'Health' ? p.health : view === 'Facility Type' ? p.facilityType : p.yardConstruction,
  );
  const projectRows: DonutRow[] = shares.map((s, i) => ({
    label: s.label,
    value: String(s.count),
    share: s.count,
    color: COLORS[i % COLORS.length],
  }));
  const work = useDashboardWork(NONE);
  // BPA-148: the hour measures are to date, at the last Locked week (the open week of the demo clock has no approved hours, so Actual read 0); the counts come from the project rows
  const packs = useDashboardWorkPackHoursAt(work.data?.progress?.lastWeekEnding);
  const wp = packs.data?.rows ?? [];
  const navigate = useNavigate();
  const readiness = work.data?.readiness ? readinessGroups(work.data.readiness) : undefined;
  const held = work.data?.readiness?.hoursHeld;
  const heldOf = [held?.ready, held?.waitingMaterials, held?.waitingDrawing, held?.waitingRevision];
  const draftHours = heldOf.reduce<number>((t, h) => t + (h ?? 0), 0);
  // The Work Packs donut is by status (Draft, Released, In Progress, Completed), as the prototype: counts from the project rows, hours from the Work Pack rows (a Draft holds estimated hours only).
  const statusValue = (status: (typeof STATUS_ORDER)[number]): number => {
    if (metric === 'Number of Work Packs') {
      const key = status === 'In Progress' ? 'inProgress' : (status.toLowerCase() as 'draft' | 'released' | 'completed');
      return rows.reduce((t, p) => t + (p.workpackStatus?.[key] ?? 0), 0);
    }
    if (status === 'Draft') return metric === 'Estimated man-hours' ? draftHours : 0;
    return wp
      .filter((r) => r.status === status)
      .reduce(
        (t, r) =>
          t +
          (metric === 'Estimated man-hours' ? r.estimatedHours : metric === 'Earned man-hours' ? r.earnedHours : r.actualHours),
        0,
      );
  };
  const wpStatus = STATUS_ORDER.map((status) => ({ status, value: statusValue(status), color: STATUS_COLORS[status] }));
  const wpTotal = wpStatus.reduce((t, x) => t + x.value, 0);
  const ringStops = (() => {
    let at = 0;
    const stops = wpStatus
      .filter((x) => x.value > 0)
      .map((x) => {
        const from = (at / wpTotal) * 100;
        at += x.value;
        return `${x.color} ${from}% ${(at / wpTotal) * 100}%`;
      });
    return wpTotal > 0 ? `conic-gradient(${stops.join(', ')})` : 'conic-gradient(var(--border) 0 100%)';
  })();
  const fmt = (v: number) => (metric === 'Number of Work Packs' ? v.toLocaleString('en-US') : hours(v));
  const [sort, setSort] = useState<StatusSort>('size');
  const shareRows = statusShare(
    rows.flatMap((p) =>
      p.workpackStatus
        ? [{ projectRef: p.projectRef, name: p.name, deltaHours: p.deltaHours, workpackStatus: p.workpackStatus }]
        : [],
    ),
    sort,
  );
  const [sharePage, setSharePage] = useState(0);
  const shownShares = shareRows.slice(sharePage * SHARE_PAGE_SIZE, (sharePage + 1) * SHARE_PAGE_SIZE);
  const shareTotal = shareRows.reduce((s, r) => s + r.total, 0);
  return (
    <SectionPanel
      id="h-pw"
      title="Projects & Work Packs"
      icon="folder"
      note={
        <>
          <strong>Business value:</strong> One view of every project's stage and health; no Work Pack is released without reserved
          material and an approved drawing.
        </>
      }
    >
      <QueryStatus query={projects} cards={1} />
      <div className="pw-grid">
        <div className="pw-card">
          <div className="pw-card__head">
            <span className="pw-card__title">
              <Icon name="folder" size={22} strokeWidth={1.6} />
              Projects
            </span>
            <label className="pw-card__pick">
              View by
              <select
                aria-label="View by"
                value={view}
                onChange={(e) => setView(e.target.value as (typeof PROJECT_VIEWS)[number])}
              >
                {PROJECT_VIEWS.map((v) => (
                  <option key={v} value={v}>
                    {PROJECT_VIEW_LABEL[v]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {projects.data ? (
            <div className="pw-projects">
              <DonutRing total={rows.length} unit="projects" alt={`${rows.length} projects by ${view}`} stops={projectRows} />
              <div className="pw-legend">
                {projectRows.map((r) => (
                  <div key={r.label} className="pw-legend__row donut-row">
                    <span className="pw-dot" style={{ background: r.color }} aria-hidden="true" />
                    <span>{r.label}</span>
                    <strong>{r.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <div className="pw-card">
          <div className="pw-card__head">
            <span className="pw-card__title">
              <Icon name="cube" size={22} strokeWidth={1.6} />
              Work Packs
            </span>
            <label className="pw-card__pick">
              Show
              <select aria-label="Show" value={metric} onChange={(e) => setMetric(e.target.value as (typeof WP_METRICS)[number])}>
                {WP_METRICS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="pw-packs">
            {projects.data ? (
              <div role="img" aria-label={`${metric} by status`} className="pw-ring" style={{ background: ringStops }}>
                <div className="pw-ring__hole">
                  <strong title={wpTotal.toLocaleString('en-US')}>
                    {metric === 'Number of Work Packs' ? wpTotal.toLocaleString('en-US') : heldHours(wpTotal).replace(' h', '')}
                  </strong>
                  <span>{metric === 'Number of Work Packs' ? 'Work Packs' : 'man-hours'}</span>
                </div>
              </div>
            ) : null}
            {readiness ? (
              <div className="readiness">
                <span className="readiness__line">
                  <strong>{readiness.line.split(' of ')[0]}</strong>
                  {` of ${readiness.line.split(' of ')[1]}`}
                </span>
                <span className="readiness__bar" role="img" aria-label={readiness.line}>
                  <span style={{ width: `${readiness.barPct}%` }} />
                </span>
                {readiness.rows.map((r, i) => (
                  <div key={r.label} className="readiness__row">
                    <span className="readiness__pill" style={{ background: READINESS_PILL[r.label] }}>
                      <i style={{ background: READINESS_DOT[r.label] }} aria-hidden="true" />
                      {r.label}
                    </span>
                    <strong>{r.count}</strong>
                    <span className="readiness__held">{heldHours(heldOf[i] ?? 0)} held</span>
                    <button
                      type="button"
                      className="readiness__eye"
                      aria-label={`Open Draft Work Packs: ${r.label}`}
                      onClick={() => navigate('/workpacks', { state: { status: 'Draft' } })}
                    >
                      <Icon name="eye" size={18} strokeWidth={1.8} />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <div className="pw-status-legend">
            {wpStatus.map((x) => (
              <span key={x.status}>
                <i style={{ background: x.color }} aria-hidden="true" />
                {x.status} <strong>{fmt(x.value)}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="bar-card status-share">
        <div className="status-share__head">
          <div>
            <div className="bar-card__title">Work Pack status by project</div>
            <span className="section-panel__sub">Share of each project's Work Packs in each status.</span>
          </div>
          <label>
            Sort
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as StatusSort);
                setSharePage(0);
              }}
            >
              {STATUS_SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="status-share__legend">
          {Object.entries(STATUS_COLORS).map(([label, color]) => (
            <span key={label}>
              <span className="readiness__dot" style={{ background: color }} aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
        {shownShares.map((r) => (
          <div key={r.projectRef} className="status-share__row">
            <span>{r.name}</span>
            <span
              className="status-share__bar"
              role="img"
              aria-label={`${r.name}: ${r.segments.map((s) => `${s.label} ${Math.round(s.pct)}%`).join(', ')}`}
            >
              {r.segments.map((s) => (
                <span
                  key={s.label}
                  title={`${s.label} ${s.count}`}
                  style={{ width: `${s.pct}%`, background: STATUS_COLORS[s.label] }}
                />
              ))}
            </span>
            <strong>{r.total}</strong>
          </div>
        ))}
        <Pager page={sharePage} total={shareRows.length} pageSize={SHARE_PAGE_SIZE} onChange={setSharePage} />
        <span className="section-panel__sub">
          {`${shareTotal} Work Packs in ${shareRows.length} ${shareRows.length === 1 ? 'project' : 'projects'} · sorted by ${SORT_LINE[sort]}`}
        </span>
      </div>
    </SectionPanel>
  );
}

/** 6 Tasks pending: the Open tasks ring and heat table (open tasks by department, persona and waiting time; BPA-148), then the open tasks by persona and project. Overdue is a wait of more than 48 hours (ASSUMPTION; no task has a due date, plan question 9). */
export function LeadershipTasksPending({ headless = false }: { headless?: boolean }) {
  const work = useDashboardWork(NONE);
  const { projects: selected } = useDashboardFilters();
  const byProject = work.data?.openTasks ? openTasksHeat(work.data.openTasks, selected) : undefined;
  const [drawer, setDrawer] = useState<DrawerData | null>(null);
  // a heat cell opens the tasks behind it (the prototype's drawer): oldest first, the Work Pack and project of each, the wait in hours. No overdue column: a task has no due date (Q9).
  const showRows = (title: string, rows: NonNullable<typeof work.data>['taskRows'] & object) => {
    const tasks = [...rows].sort((a, b) => (b.waitHours ?? -1) - (a.waitHours ?? -1));
    setDrawer({
      title,
      rule: 'Open tasks, oldest first. A task has no due date, so no deadline is shown.',
      head: ['Persona', 'Task', 'Work Pack', 'Project', 'Waiting'],
      rows: tasks.map((t) => [
        PERSONAS[t.group]?.name ?? t.group,
        t.task,
        t.workpackNumber ?? '—',
        t.projectRef,
        t.waitHours === undefined ? '—' : `${Math.round(t.waitHours)} h`,
      ]),
    });
  };
  const open = (title: string, keep: (t: { group: string; task: string; projectRef: string }) => boolean) =>
    showRows(title, (work.data?.taskRows ?? []).filter(keep));
  return (
    <SectionPanel
      id="h-dp"
      title="Tasks pending"
      subtitle="Open work by role and Work Pack status."
      icon="tasks"
      headless={headless}
    >
      <QueryStatus query={work} />
      {work.data ? (
        <div className="open-tasks-grid">
          <OpenTasksCard tasks={work.data.taskRows ?? []} onOpen={showRows} />
          <OpenTasksHeat tasks={work.data.taskRows ?? []} onOpen={showRows} />
        </div>
      ) : null}
      {byProject && byProject.rows.length > 0 ? (
        <HeatTable
          label="Open tasks by persona and project"
          first="Department · persona"
          columns={byProject.columns}
          rows={byProject.rows}
          empty="Nothing is waiting."
          onCell={(row, column) => open(`${row.label} · ${column}`, (t) => t.group === row.key && t.projectRef === column)}
        />
      ) : null}
      {work.data ? <TasksPendingTable rows={work.data.taskRows ?? []} /> : null}
      {drawer ? <DataDrawer kicker="Tasks pending" data={drawer} onClose={() => setDrawer(null)} /> : null}
    </SectionPanel>
  );
}

const MANPOWER_VIEWS = ['Position', 'Employee Type', 'Yard Supervisor', 'Department'] as const;

/** The Production Resource Utilization shown by Progress to date and Manpower: the selected dates when they hold approved hours, else the last Locked week. */
export function useUtilizationPct(): number | undefined {
  const { d, lastWeekEnding } = useProgress();
  const manpower = useDashboardManpower(NONE);
  const lastWeek = useUtilizationAt(lastWeekEnding);
  const filters = useDashboardFilters();
  const own = d
    ? utilization({ approvedHours: d.actualHours ?? 0, workers: manpower.data?.workers ?? 0, from: filters.from, to: filters.to })
    : undefined;
  const fallback =
    lastWeek.hours.data && lastWeek.manpower.data
      ? utilization({
          approvedHours: lastWeek.hours.data.actualHours ?? 0,
          workers: lastWeek.manpower.data.workers ?? 0,
          from: lastWeek.range.from,
          to: lastWeek.range.to,
        })
      : undefined;
  return own !== undefined && utilizationUsesSelectedDates(d?.actualHours ?? 0, filters.from, lastWeekEnding)
    ? own
    : (fallback ?? own);
}

/** 9 Manpower: by Position, Employee Type, Yard Supervisor or Department, and Required vs Available next week (docs/ui-prototype/02-Leadership-dashboard.html). */
export function LeadershipManpower({ headless = false }: { headless?: boolean }) {
  const read = useDashboardManpower(NONE);
  const people = useDashboardWorkers(NONE);
  const rva = useRequiredVsAvailable();
  const util = useUtilizationPct();
  const [view, setView] = useState<(typeof MANPOWER_VIEWS)[number]>('Position');
  const d = read.data;
  const workers = people.data?.rows ?? [];
  const split =
    view === 'Yard Supervisor'
      ? splitBy(workers, (w) => w.yardSupervisor, 'No supervisor')
      : view === 'Department'
        ? splitBy(workers, (w) => w.department, 'Not set')
        : [];
  const max = Math.max(1, ...(rva ?? []).flatMap((r) => [r.required, r.available]));
  const short = (rva ?? []).filter((r) => r.gap < 0);
  const nextWeek = d?.nextWeek ? isoWeek(d.nextWeek.to) : undefined;
  return (
    <SectionPanel
      id="h-mp"
      headless={headless}
      title="Manpower"
      subtitle={
        d
          ? `${d.workers.toLocaleString('en-US')} workers with hours${util !== undefined ? ` · Utilization ${util}%` : ''}`
          : 'Workers who booked hours in the selected dates.'
      }
      note={
        <>
          <strong>Business value:</strong> Hours and headcount per Worker and Work Pack in one place for the first time.
        </>
      }
      icon="user"
    >
      <QueryStatus query={read} cards={1} />
      {d ? (
        <>
          <div className="mp-grid">
            <div className="pw-card">
              <div className="pw-card__head">
                <span />
                <label className="pw-card__pick">
                  View by
                  <select
                    aria-label="View by"
                    value={view}
                    onChange={(e) => setView(e.target.value as (typeof MANPOWER_VIEWS)[number])}
                  >
                    {MANPOWER_VIEWS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {view === 'Position' ? (
                <ButterflyList
                  rows={(d.positions ?? []).map((p) => ({ label: p.position, left: p.directHire, right: p.rental }))}
                />
              ) : view === 'Yard Supervisor' || view === 'Department' ? (
                <ButterflyList rows={split.map((g) => ({ label: g.label, left: g.directHire, right: g.rental }))} />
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
            </div>
            {rva ? (
              <div className="pw-card rva">
                <div className="rva__head">
                  <strong>
                    {nextWeek !== undefined ? `Required vs Available · Week ${nextWeek}` : 'Required vs Available next week'}
                  </strong>
                  <span className={short.length > 0 ? 'rva__short' : 'section-panel__sub'}>
                    {short.length > 0
                      ? `${short.length} ${short.length === 1 ? 'Position' : 'Positions'} short`
                      : 'Enough people for next week'}
                  </span>
                </div>
                {rva.map((r) => (
                  <div key={r.position} className="rva__row">
                    <span>{r.position}</span>
                    <span
                      className="rva__track"
                      role="img"
                      aria-label={`${r.position}: required ${r.required}, available ${r.available}`}
                    >
                      <span
                        className={r.gap < 0 ? 'rva__link rva__link--short' : 'rva__link'}
                        style={{
                          left: `${(Math.min(r.required, r.available) / max) * 100}%`,
                          width: `${(Math.abs(r.required - r.available) / max) * 100}%`,
                        }}
                      />
                      <span className="rva__dot rva__dot--req" style={{ left: `${(r.required / max) * 100}%` }} />
                      <span className="rva__dot rva__dot--av" style={{ left: `${(r.available / max) * 100}%` }} />
                    </span>
                    <span>{`${r.required} · ${r.available}`}</span>
                    <strong className={r.gap < 0 ? 'rva__gap rva__gap--short' : 'rva__gap'}>{r.gapLabel}</strong>
                  </div>
                ))}
                <div className="rva__legend">
                  <span>
                    <i className="rva__dot rva__dot--req" aria-hidden="true" />
                    Required
                  </span>
                  <span>
                    <i className="rva__dot rva__dot--av" aria-hidden="true" />
                    Available
                  </span>
                  <span className="rva__gap--short">Red line · short</span>
                </div>
              </div>
            ) : null}
          </div>
          <div className="kpi-grid">
            <KpiTile
              label="Workers with hours"
              dot={PALETTE.primary}
              value={d.workers.toLocaleString('en-US')}
              sub="In the period"
            />
            <KpiTile
              label="Direct Hire"
              dot={PALETTE.primary}
              value={d.directHire.toLocaleString('en-US')}
              sub="Workers with hours"
            />
            <KpiTile label="Rental" dot="#8e6cc9" value={d.rental.toLocaleString('en-US')} sub="Workers with hours" />
            <KpiTile
              label="Utilization"
              dot="#2e9a5e"
              value={util !== undefined ? `${util}%` : '—'}
              sub="Production Resource Utilization"
            />
          </div>
        </>
      ) : null}
    </SectionPanel>
  );
}
