import type { DashboardTimeSheets } from '../dashboard.types';
import type { StatusColumn } from '../dashboard.types';
import { PERSONAS } from '@/utils/personas';
import { countBy } from './groups';

/** 0 for an empty cell, then 1 to 4 by the share of the largest count (the darkest is the maximum). */
export function heatLevel(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || max <= 0) {
    return 0;
  }
  return Math.max(1, Math.ceil((count / max) * 4)) as 1 | 2 | 3 | 4;
}

export type HeatCell = { count: number; level: 0 | 1 | 2 | 3 | 4 };
export type HeatRow = { key: string; label: string; sub?: string; cells: HeatCell[] };
export type Heat = { columns: string[]; rows: HeatRow[] };

/**
 * Tasks pending, as a heat table: one row per role card of the `work` read (role group and task), one column per Work Pack status, the count under the status where the card sits.
 * Overdue is not shown: no task carries a due date (plan question 9).
 */
export function tasksHeat(statuses: StatusColumn[]): Heat {
  const columns = statuses.map((s) => s.status);
  const cards = statuses.flatMap((s, i) => s.roles.map((r) => ({ r, column: i })));
  const max = Math.max(0, ...cards.map((c) => c.r.count));
  return {
    columns,
    rows: cards.map(({ r, column }) => ({
      key: `${r.group}/${r.task}`,
      label: r.task,
      sub: r.group,
      cells: columns.map((_, i) => {
        const count = i === column ? r.count : 0;
        return { count, level: heatLevel(count, max) };
      }),
    })),
  };
}

/** The six statuses of a time sheet line, in the contract's order. */
export const TIME_SHEET_STATUSES = [
  'Draft',
  'With Timekeeper',
  'With Production Supervisor',
  'With PPC Team',
  'Returned',
  'Approved',
];
export type TimeSheetView = 'Project' | 'Facility Type' | 'Yard Supervisor';

/**
 * The Production Time Sheet heatmap (the prototype's Time sheets screen): time sheets counted by status for each Project, Facility Type or Yard Supervisor. A line has no project, so the
 * project is that of its Work Pack (`projectOf`, from the Work Pack hours read) and the Facility Type that of the project (`facilityOf`, from the project list); what cannot be found is
 * "Not set". A line with no Yard Supervisor is "No supervisor". With `sortBy` the rows with the most time sheets in that status come first.
 */
export function timeSheetHeat(
  rows: DashboardTimeSheets['rows'],
  view: TimeSheetView,
  lookup: { projectOf: Map<string, string>; facilityOf: (projectRef: string) => string | undefined },
  sortBy?: string,
): Heat {
  const keyOf = (r: DashboardTimeSheets['rows'][number]) => {
    const project = lookup.projectOf.get(r.workpackNumber);
    if (view === 'Project') return project;
    if (view === 'Facility Type') return project ? lookup.facilityOf(project) : undefined;
    return r.yardSupervisor ?? 'No supervisor';
  };
  const labels = countBy(rows, keyOf).map((s) => s.label);
  const counts = new Map<string, number[]>(labels.map((l) => [l, TIME_SHEET_STATUSES.map(() => 0)]));
  for (const r of rows) {
    const column = TIME_SHEET_STATUSES.indexOf(r.status);
    const arr = counts.get(keyOf(r) || 'Not set');
    if (arr && column >= 0) arr[column] += 1;
  }
  const max = Math.max(0, ...[...counts.values()].flat());
  const built: HeatRow[] = labels.map((l) => ({
    key: l,
    label: l,
    cells: (counts.get(l) ?? []).map((count) => ({ count, level: heatLevel(count, max) })),
  }));
  // by name (or by the count of one status, the biggest first, then by name); the rows for what cannot be found are always last
  const at = sortBy ? TIME_SHEET_STATUSES.indexOf(sortBy) : -1;
  const unknown = (l: string) => (l === 'Not set' || l === 'No supervisor' ? 1 : 0);
  built.sort(
    (a, b) =>
      unknown(a.label) - unknown(b.label) ||
      (at >= 0 ? b.cells[at].count - a.cells[at].count : 0) ||
      a.label.localeCompare(b.label),
  );
  return { columns: TIME_SHEET_STATUSES, rows: built };
}

/** The department of each group that holds work (the prototype's four; ASSUMPTION, the same departments as `utils/personas`). */
export const DEPARTMENT_OF: Record<string, string> = {
  'time-method-analyst': 'PPC',
  'production-planner': 'PPC',
  'ppc-team': 'PPC',
  'production-team': 'Production',
  timekeeper: 'Production',
  'production-supervisor': 'Production',
  'project-engineer': 'Engineering',
  'project-manager': 'Project Management',
};
const DEPARTMENTS = ['PPC', 'Production', 'Engineering', 'Project Management'];

/** Open tasks as a heat table (BPA-118 PR 2): a row per group (its department beside it), a column per selected project. No overdue figure (Q9). */
export function openTasksHeat(openTasks: { projectRef: string; group: string; count: number }[], projects: string[]): Heat {
  const mine = openTasks.filter((t) => projects.includes(t.projectRef));
  const groups = [...new Set(mine.map((t) => t.group))].sort(
    (a, b) =>
      DEPARTMENTS.indexOf(DEPARTMENT_OF[a] ?? '') - DEPARTMENTS.indexOf(DEPARTMENT_OF[b] ?? '') ||
      (PERSONAS[a]?.name ?? a).localeCompare(PERSONAS[b]?.name ?? b),
  );
  const columns = projects.filter((p) => mine.some((t) => t.projectRef === p));
  const count = (g: string, p: string) =>
    mine.filter((t) => t.group === g && t.projectRef === p).reduce((s, t) => s + t.count, 0);
  const max = Math.max(0, ...groups.flatMap((g) => columns.map((p) => count(g, p))));
  return {
    columns,
    rows: groups.map((g) => ({
      key: g,
      label: PERSONAS[g]?.name ?? g,
      sub: DEPARTMENT_OF[g],
      cells: columns.map((p) => ({ count: count(g, p), level: heatLevel(count(g, p), max) })),
    })),
  };
}
