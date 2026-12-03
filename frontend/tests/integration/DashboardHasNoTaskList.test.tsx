import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { PERSONAS } from '@/utils/personas';

// BPA-146 (Ahsan, 4 Dec 2026): the Dashboard of every persona has no "My tasks" table and no "Assignment files to submit" table: both belong to the My tasks page. The Dashboard keeps its sections and, for
// the cost controller and the project manager, "My alerts". The "Open <task>" button of a Work Pack's open tasks panel now opens the task on My tasks, where the task list lives.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const ROW = {
  workpackNumber: 'WP-000002',
  activityRef: 'A-2201',
  drawingRef: 'DWG-121',
  departmentRef: 'Fabrication',
  projectRef: 'PRJ-139',
  status: 'Released',
  assignmentState: 'AwaitingFile',
  plannedStartDate: '2026-11-10',
  plannedEndDate: '2026-11-20',
  approvedPct: null,
  approvedWeekEnding: null,
  earnedManhours: null,
};
const TASK = {
  key: '77',
  name: 'Schedule Work Pack',
  elementId: 'UserTask_ScheduleWorkPack',
  processInstanceKey: '9',
  workpackNumber: 'WP-000002',
  creationDate: '2026-11-01T06:00:00Z',
};

function open(group: string, path = '/') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/workpacks') return json(200, [ROW]);
      if (p === '/api/v1/workpacks/WP-000002')
        return json(200, {
          summary: ROW,
          overview: { completionDate: '2026-12-31', phases: [], materials: [] },
          workers: [],
          hours: { lines: [], totalHours: 0 },
          progress: [],
        });
      if (p === '/api/v1/workpacks/WP-000002/history') return json(200, { items: [], total: 0 });
      if (p === '/api/v1/workpacks/WP-000002/open-tasks')
        return json(200, [
          {
            key: '77',
            name: 'Schedule Work Pack',
            candidateGroups: ['production-planner'],
            creationDate: '2026-11-01T06:00:00Z',
            canOpen: true,
          },
        ]);
      if (p === '/api/v1/tasks') return json(200, [TASK]);
      if (p === '/api/v1/variance-alerts') return json(200, []);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
  return { user: userEvent.setup() };
}

describe('BPA-146 the Dashboard has no task tables', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it.each(Object.keys(PERSONAS))('BPA146_theDashboardOf_%s_hasNoMyTasksAndNoAssignmentFilesTable', async (group) => {
    open(group);
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
    await screen.findByRole('navigation', { name: 'Main' });
    expect(screen.queryByRole('region', { name: 'My tasks' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Assignment files to submit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'My tasks' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Assignment files to submit' })).not.toBeInTheDocument();
  });

  it('BPA146_theCostControllerAndTheProjectManagerStillHaveMyAlertsOnTheDashboard', async () => {
    open('cost-controller');
    expect(await screen.findByRole('region', { name: 'My alerts' })).toBeInTheDocument();
    cleanup();
    open('project-engineer');
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
    expect(screen.queryByRole('region', { name: 'My alerts' })).not.toBeInTheDocument();
  });

  it('BPA146_myTasksStillHasTheTaskTableAndTheAssignmentFilesForTheProductionTeam', async () => {
    open('production-team', '/tasks');
    expect(await screen.findByRole('region', { name: 'My tasks' })).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'My tasks' })).toBeInTheDocument();
    expect(screen.getAllByRole('table')).toHaveLength(1); // one table: the tasks and the Work Packs waiting for a file together
  });

  it('BPA146_theOpenTasksPanelOpensTheTaskOnMyTasks', async () => {
    const { user } = open('production-planner', '/workpacks/WP-000002');
    await user.click(await screen.findByRole('button', { name: /Open Schedule Work Pack/ }));
    await waitFor(() => expect(window.location.pathname).toBe('/tasks'));
  });
});
