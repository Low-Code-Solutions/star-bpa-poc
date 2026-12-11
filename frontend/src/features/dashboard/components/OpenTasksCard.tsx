import { useState } from 'react';
import { Icon } from '@/components/common/Icon';
import { OPEN_TASKS_VIEWS, openTasksDonut, type OpenTask, type OpenTasksView } from '../reports/openTasks';

/**
 * Open tasks (Leadership Tasks pending; docs/ui-prototype/02-Leadership-dashboard.html): a ring of every open task with the overdue count in red, "View by" Department or Waiting time, and one row
 * per slice (count and, by department, an overdue pill). A row opens the tasks behind it. Overdue (ASSUMPTION): a task that has waited more than 48 hours, as no task has a due date.
 */
export function OpenTasksCard<T extends OpenTask>({ tasks, onOpen }: { tasks: T[]; onOpen: (title: string, rows: T[]) => void }) {
  const [view, setView] = useState<OpenTasksView>('Department');
  const d = openTasksDonut(tasks, view);
  const sum = d.groups.reduce((t, g) => t + g.count, 0);
  let at = 0;
  const stops = d.groups.map((g) => {
    const from = (at / sum) * 100;
    at += g.count;
    return `${g.color} ${from}% ${(at / sum) * 100}%`;
  });
  const ring = sum > 0 ? `conic-gradient(${stops.join(', ')})` : 'conic-gradient(var(--border) 0 100%)';
  const alt = `Open tasks by ${view === 'Department' ? 'department' : 'waiting time'}: ${d.groups.map((g) => `${g.label} ${g.count}`).join(', ')}`;
  return (
    <div className="pw-card open-tasks">
      <div className="pw-card__head">
        <span className="pw-card__title">
          <Icon name="tasks" size={22} strokeWidth={1.6} />
          Open tasks
        </span>
        <label className="pw-card__pick">
          View by
          <select aria-label="View open tasks by" value={view} onChange={(e) => setView(e.target.value as OpenTasksView)}>
            {OPEN_TASKS_VIEWS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="open-tasks__body">
        <div role="img" aria-label={alt} className="pw-ring" style={{ background: ring }}>
          <div className="pw-ring__hole">
            <strong>{d.total.toLocaleString('en-US')}</strong>
            <span>open tasks</span>
            <span className="open-tasks__od">{d.overdue.toLocaleString('en-US')} overdue</span>
          </div>
        </div>
        <div className="open-tasks__legend">
          {d.groups.map((g) => (
            <button
              key={g.label}
              type="button"
              className="open-tasks__row"
              onClick={() => onOpen(`Open tasks · ${g.label}`, g.rows as T[])}
            >
              <span className="pw-dot" style={{ background: g.color }} aria-hidden="true" />
              <span className="open-tasks__label">{g.label}</span>
              <strong>{g.count.toLocaleString('en-US')}</strong>
              {g.overdue > 0 ? <span className="open-tasks__pill">{g.overdue.toLocaleString('en-US')} overdue</span> : <span />}
            </button>
          ))}
        </div>
      </div>
      <p className="open-tasks__note">
        {view === 'Department'
          ? 'Open tasks per department, with how many are overdue · click a department for its tasks'
          : 'Open tasks by how long they have waited · click a slice for its tasks'}
        {d.withoutWait > 0 && view === 'Waiting time' ? ` · ${d.withoutWait} with no stored start are not in a slice` : ''}
        {' · overdue = waiting more than 48 hours'}
      </p>
    </div>
  );
}
