import { PERSONAS } from '@/utils/personas';
import { WAIT_LIMIT_HOURS } from './attention';
import { PALETTE } from '@/styles/palette';

/** The open tasks of the Leadership Tasks pending page as a donut (docs/ui-prototype/02-Leadership-dashboard.html, "Open tasks"): by department, or by waiting time. Pure. */
export type OpenTask = { group: string; task: string; projectRef: string; waitHours?: number };
export type OpenTasksView = 'Department' | 'Waiting time';
export const OPEN_TASKS_VIEWS: OpenTasksView[] = ['Department', 'Waiting time'];

const DEPARTMENTS: [string, string][] = [
  ['PPC', PALETTE.blueDeep],
  ['Production', PALETTE.primary],
  ['Engineering', '#b88a00'],
  ['Project Management', '#8e6cc9'],
];
const AGES: [string, string, number, number][] = [
  ['Under 24 h', PALETTE.blueMid, 0, 24],
  ['24–48 h', PALETTE.primary, 24, 48],
  ['48–72 h', '#b88a00', 48, 72],
  ['Over 72 h', '#d64545', 72, Number.POSITIVE_INFINITY],
];

/** Overdue (ASSUMPTION, no task has a due date): the task has waited more than the portal's 48-hour limit, the same limit as Needs attention. */
export const isOverdue = (t: OpenTask) => t.waitHours !== undefined && t.waitHours > WAIT_LIMIT_HOURS;

export function openTasksDonut(tasks: OpenTask[], view: OpenTasksView) {
  const groups = (
    view === 'Department'
      ? DEPARTMENTS.map(([label, color]) => ({
          label,
          color,
          rows: tasks.filter((t) => PERSONAS[t.group]?.department === label),
        }))
      : AGES.map(([label, color, from, to]) => ({
          label,
          color,
          rows: tasks.filter((t) => t.waitHours !== undefined && t.waitHours >= from && t.waitHours < to),
        }))
  )
    .filter((g) => g.rows.length > 0)
    .map((g) => ({
      label: g.label,
      color: g.color,
      rows: g.rows,
      count: g.rows.length,
      overdue: view === 'Department' ? g.rows.filter(isOverdue).length : 0,
    }));
  return {
    total: tasks.length,
    overdue: tasks.filter(isOverdue).length,
    withoutWait: tasks.filter((t) => t.waitHours === undefined).length,
    groups,
  };
}

export const AGE_BUCKETS: { label: string; from: number; to: number; red: boolean }[] = [
  { label: 'Under 24 h', from: 0, to: 24, red: false },
  { label: '24–48 h', from: 24, to: 48, red: false },
  { label: '48–72 h', from: 48, to: 72, red: true },
  { label: 'Over 72 h', from: 72, to: Number.POSITIVE_INFINITY, red: true },
];

/** The prototype's heat table of the open tasks: departments, in the donut's order, each with its persona/task rows counted into the four waiting buckets (the two red ones are overdue). Pure. */
export function openTasksHeat<T extends OpenTask>(tasks: T[]) {
  let max = 1;
  const departments = DEPARTMENTS.map(([label]) => {
    const inDept = tasks.filter((t) => PERSONAS[t.group]?.department === label);
    const keys = [...new Set(inDept.map((t) => `${t.group}|${t.task}`))];
    const rows = keys.map((key) => {
      const [group, task] = key.split('|');
      const mine = inDept.filter((t) => t.group === group && t.task === task);
      const counts = AGE_BUCKETS.map((b) =>
        mine.filter((t) => t.waitHours !== undefined && t.waitHours >= b.from && t.waitHours < b.to),
      );
      counts.forEach((c) => (max = Math.max(max, c.length)));
      return { key, group, persona: PERSONAS[group]?.name ?? group, task, total: mine.length, cells: counts };
    });
    return { label, open: inDept.length, overdue: inDept.filter(isOverdue).length, rows };
  }).filter((d) => d.open > 0);
  return { departments, max };
}
