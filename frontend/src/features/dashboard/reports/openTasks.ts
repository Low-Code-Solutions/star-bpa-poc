import { PERSONAS } from '@/utils/personas';
import { WAIT_LIMIT_HOURS } from './attention';

/** The open tasks of the Leadership Tasks pending page as a donut (docs/ui-prototype/02-Leadership-dashboard.html, "Open tasks"): by department, or by waiting time. Pure. */
export type OpenTask = { group: string; task: string; projectRef: string; waitHours?: number };
export type OpenTasksView = 'Department' | 'Waiting time';
export const OPEN_TASKS_VIEWS: OpenTasksView[] = ['Department', 'Waiting time'];

const DEPARTMENTS: [string, string][] = [
  ['PPC', '#1f4e79'],
  ['Production', '#289cc1'],
  ['Engineering', '#b88a00'],
  ['Project Management', '#8e6cc9'],
];
const AGES: [string, string, number, number][] = [
  ['Under 24 h', '#4e79c7', 0, 24],
  ['24–48 h', '#289cc1', 24, 48],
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
