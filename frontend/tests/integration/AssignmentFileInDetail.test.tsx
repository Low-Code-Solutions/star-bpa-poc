import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-146 CP6 (changed by Ahsan, 3 Dec 2026, replaces the Assignments page): the Worker assignment file is uploaded in the Work Pack detail, one place. The Production Team sees an "Assignment file" tab
// and, at the top right of the detail, "Upload assignment file" for a scheduled Work Pack that has no file; My tasks lists those Work Packs for the Production Team ("Submit Worker assignment", with a mark
// when the planned start has passed) and opens the detail on that tab. There is no Assignments page and no "Worker assignments" pill. There is no Camunda user task for the file (BPA-12, D58: the process
// waits for the file's message), so the entries are read from the Work Pack list, not from the task API. The upload, its result and the all-or-none rule are the Stories' (BPA-12, BPA-13).
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const wp = (
  n: number,
  status: string,
  assignmentState: string | null,
  start: string | null = '2026-11-25',
  project = 'PRJ-139',
) => ({
  workpackNumber: `WP-${String(n).padStart(6, '0')}`,
  activityRef: 'A-2201',
  drawingRef: 'DWG-121',
  departmentRef: 'Fabrication',
  projectRef: project,
  status,
  assignmentState,
  plannedStartDate: start,
  plannedEndDate: start ? '2026-12-06' : null,
  approvedPct: null,
  approvedWeekEnding: null,
  earnedManhours: null,
});

const ROWS = [
  wp(1, 'Draft', null, null),
  wp(2, 'Released', 'AwaitingFile', '2026-11-10'), // the planned start has passed (the business date below is 19-Nov-2026)
  wp(3, 'Released', null, '2026-11-25', 'PRJ-140'),
  wp(4, 'In Progress', 'Assigned', '2026-11-03'),
  wp(5, 'Released', 'Assigning', '2026-11-04'),
  wp(6, 'Released', null, null), // not scheduled
];

const detailOf = (row: ReturnType<typeof wp>) => ({
  summary: row,
  overview: { completionDate: '2026-12-31', phases: [{ phase: 'Cutting', manhours: 80 }], materials: [] },
  workers: [],
  hours: { lines: [], totalHours: 0 },
  progress: [],
});

const result = (rows: Array<{ outcome: string; workpackNumber?: string }>) => ({
  id: '3f0c7a52-9e1c-4d6e-8d52-0a1b2c3d4e5f',
  fileName: 'assignment_WP-000002.xlsx',
  receivedAt: '2026-11-19T06:00:00Z',
  rows: rows.map((r, i) => ({
    rowNumber: i + 2,
    workpackNumber: r.workpackNumber ?? 'WP-000002',
    badgeNo: `E10${i}`,
    workerName: `Worker E10${i}`,
    outcome: r.outcome,
  })),
});

function open(
  group: string,
  path: string,
  uploaded: unknown = result([{ outcome: 'Assigned' }, { outcome: 'Assigned' }]),
  rows: ReturnType<typeof wp>[] = ROWS,
) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/api/v1/workpacks') return json(200, rows);
      const m = /^\/api\/v1\/workpacks\/(WP-\d+)$/.exec(p);
      if (m) {
        const row = rows.find((r) => r.workpackNumber === m[1]);
        return row ? json(200, detailOf(row)) : json(404, {});
      }
      if (/\/release-context$/.test(p))
        return json(200, { workpackNumber: 'WP-000002', drawingRef: 'DWG-121', revisions: [], reservations: [] });
      if (/\/history$/.test(p)) return json(200, { items: [], total: 0 });
      if (/\/open-tasks$/.test(p)) return json(200, []);
      if (p === '/api/v1/assignment-files' && input.method === 'POST') return json(201, uploaded);
      if (p === '/api/v1/assignment-files/template') return new Response(new Blob(['x']), { status: 200 });
      if (p === '/api/v1/tasks') return json(200, []);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
  return { user: userEvent.setup() };
}

const choose = async (user: ReturnType<typeof userEvent.setup>) => {
  const file = new File(['xlsx'], 'assignment_WP-000002.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  await user.upload(await screen.findByLabelText('Assignment file', { selector: 'input' }), file);
  await user.click(screen.getByRole('button', { name: 'Upload' }));
};
const checkLabels = () =>
  within(screen.getByRole('complementary', { name: 'Checks' }))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('strong')?.textContent);

describe('BPA-146 the assignment file is uploaded in the Work Pack detail', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA146_theProductionTeamHasTheAssignmentFileTabAndNobodyElseDoes', async () => {
    open('production-team', '/workpacks/WP-000002');
    expect(await screen.findByRole('tab', { name: 'Assignment file' })).toBeInTheDocument();
    cleanup();
    for (const group of ['ppc-team', 'time-method-analyst', 'production-planner', 'project-engineer', 'supervisor']) {
      open(group, '/workpacks/WP-000002');
      await screen.findByRole('tab', { name: 'Overview' });
      expect(screen.queryByRole('tab', { name: 'Assignment file' })).not.toBeInTheDocument();
      cleanup();
    }
  });

  it('BPA146_uploadAssignmentFileSitsAtTheTopRightForAScheduledWorkPackWithNoFile', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const { user } = open('production-team', '/workpacks/WP-000002');
    const button = await screen.findByRole('button', { name: 'Upload assignment file' });
    expect(button).toHaveClass('button--primary');
    const head = button.closest('.page-header') as HTMLElement;
    expect(within(head).getByRole('heading', { level: 1, name: 'Work Pack WP-000002' })).toBeInTheDocument();

    await user.click(button);

    expect(screen.getByRole('tab', { name: 'Assignment file' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Assignment file', { selector: 'input' })).toBeInTheDocument(); // the file input
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it.each(['WP-000004', 'WP-000005'])('BPA146_noUploadButtonOnceTheWorkPackHasAFileOrIsAssigning_%s', async (number) => {
    open('production-team', `/workpacks/${number}`);
    await screen.findByRole('tab', { name: 'Assignment file' });
    expect(screen.queryByRole('button', { name: 'Upload assignment file' })).not.toBeInTheDocument();
  });

  it('BPA146_noUploadButtonForAWorkPackThatIsNotScheduled', async () => {
    open('production-team', '/workpacks/WP-000006');
    await screen.findByRole('tab', { name: 'Assignment file' });
    expect(screen.queryByRole('button', { name: 'Upload assignment file' })).not.toBeInTheDocument();
  });

  it('BPA146_theChecksStartWithNoFile', async () => {
    const { user } = open('production-team', '/workpacks/WP-000002');
    await user.click(await screen.findByRole('tab', { name: 'Assignment file' }));
    expect(checkLabels()).toEqual(['No file yet', '0 rows valid', '0 rows rejected']);
    const aside = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(aside).getByText('No file yet').closest('li')).toHaveAttribute('data-state', 'fail');
    expect(within(aside).getByText('Upload the Excel file')).toBeInTheDocument();
  });

  it('BPA146_aFileWithValidRowsShowsThemPassedAndHandsOffToTheSupervisor', async () => {
    const { user } = open('production-team', '/workpacks/WP-000002');
    await user.click(await screen.findByRole('tab', { name: 'Assignment file' }));
    await choose(user);
    await waitFor(() => expect(checkLabels()).toEqual(['assignment_WP-000002.xlsx', '2 rows valid', '0 rows rejected']));
    const aside = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(aside).getByText('2 rows valid').closest('li')).toHaveAttribute('data-state', 'pass');
    expect(within(aside).getByText('Work Pack moves to Assigning, then Assigned')).toBeInTheDocument();
    expect(
      await screen.findByText('WP-000002: 2 Workers assigned; Digital Time sheets ready. Next step: Supervisor.'),
    ).toBeInTheDocument();
  });

  it('BPA146_rejectedRowsAreCountedWithTheirConsequenceAndNothingIsHandedOff', async () => {
    const { user } = open(
      'production-team',
      '/workpacks/WP-000002',
      result([{ outcome: 'Worker not in worker master data' }, { outcome: 'Worker listed twice for this Work Pack' }]),
    );
    await user.click(await screen.findByRole('tab', { name: 'Assignment file' }));
    await choose(user);
    await waitFor(() => expect(checkLabels()).toEqual(['assignment_WP-000002.xlsx', '0 rows valid', '2 rows rejected']));
    const aside = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(aside).getByText('2 rows rejected').closest('li')).toHaveAttribute('data-state', 'fail');
    expect(within(aside).getByText('They get no Journal Line or time sheet; fix them and resend')).toBeInTheDocument();
    expect(screen.queryByText(/Workers assigned/)).not.toBeInTheDocument();
  });

  it('BPA146_rowsStillPendingHandOffNothingUntilTheyAreDecided', async () => {
    const { user } = open('production-team', '/workpacks/WP-000002', result([{ outcome: 'Pending' }, { outcome: 'Pending' }]));
    await user.click(await screen.findByRole('tab', { name: 'Assignment file' }));
    await choose(user);
    await waitFor(() => expect(checkLabels()).toEqual(['assignment_WP-000002.xlsx', '0 rows valid', '0 rows rejected']));
    expect(screen.queryByText(/Workers assigned/)).not.toBeInTheDocument();
  });

  it('BPA146_oneValidRowSaysOneWorker', async () => {
    const { user } = open('production-team', '/workpacks/WP-000002', result([{ outcome: 'Assigned' }]));
    await user.click(await screen.findByRole('tab', { name: 'Assignment file' }));
    await choose(user);
    expect(
      await screen.findByText('WP-000002: 1 Worker assigned; Digital Time sheets ready. Next step: Supervisor.'),
    ).toBeInTheDocument();
  });

  it('BPA146_myTasksHasOneTableWithTheWorkPacksWaitingForAFileAsRows', async () => {
    open('production-team', '/tasks');
    const table = await screen.findByRole('table', { name: 'My tasks' });
    await within(table).findByText('WP-000002');
    expect(screen.getAllByRole('table')).toHaveLength(1); // one table, not a tasks table and an assignment files table
    expect(screen.queryByRole('table', { name: 'Assignment files to submit' })).not.toBeInTheDocument();
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Task', 'Reference', 'Details', 'Waiting', 'Action']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(
      rows.map((r) =>
        within(r)
          .getAllByRole('cell')
          .slice(0, 4)
          .map((c) => c.textContent),
      ),
    ).toEqual([
      // changed 12 Dec 2026: the latest planned start first
      [
        'Submit Worker assignmentUpload the Worker assignment file for WP-000003; planned start 25-Nov-2026',
        'WP-000003',
        'PRJ-140 · A-2201 · DWG-121', // changed 16 Dec 2026 (BPA-148): the Details column names the project and the D365 references, the date stays in the hint
        'Waiting for file',
      ], // BPA-148: the cell also says what to do
      [
        'Submit Worker assignmentUpload the Worker assignment file for WP-000002; planned start 10-Nov-2026',
        'WP-000002',
        'PRJ-139 · A-2201 · DWG-121',
        'Overdue',
      ], // the planned start has passed (ASSUMPTION: the Stories give no overdue rule)
    ]);
    expect(within(rows[1]).getByText('Overdue')).toHaveClass('list-table__warn');
    const action = within(rows[1]).getByRole('button', { name: 'Submit Worker assignment WP-000002' });
    expect(action).toHaveAttribute('title', 'Submit Worker assignment');
    expect(action).toHaveClass('row-action--icon');
    expect(action.querySelector('svg')).not.toBeNull();
  });

  it('BPA148_theMyTasksMenuItemCountsTheWorkPacksWaitingForAFile', async () => {
    open('production-team', '/workpacks');
    expect(await screen.findByLabelText('2 open')).toBeInTheDocument();
  });

  it('BPA148_theBellTellsTheProductionTeamWhatIsPending', async () => {
    open('production-team', '/tasks');
    const user = userEvent.setup();
    await within(await screen.findByRole('table', { name: 'My tasks' })).findByText('WP-000002');
    await user.click(await screen.findByRole('button', { name: 'Notifications' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Notifications' }));
    expect(
      await dialog.findByText(
        'To do: Submit Worker assignment · WP-000003. Upload the Worker assignment file; planned start 25-Nov-2026',
      ),
    ).toBeInTheDocument();
    expect(dialog.getByText(/To do: Submit Worker assignment · WP-000002.*overdue since 10-Nov-2026/)).toBeInTheDocument();
  });

  it('BPA146_theOneTablePagesTenRowsAtATime', async () => {
    const many = Array.from({ length: 12 }, (_, i) => wp(i + 1, 'Released', 'AwaitingFile', '2026-11-25'));
    open('production-team', '/tasks', result([]), many);
    const table = await screen.findByRole('table', { name: 'My tasks' });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(11));
    expect(screen.getByText('1–10 of 12')).toBeInTheDocument();
  });

  it('BPA148_anEntryOpensTheSubmitWorkerAssignmentPage', async () => {
    // changed 13 Dec 2026 (Ahsan): the entry opens its own page, as the prototype draws it (it opened the Assignment file tab of the Work Pack before)
    const { user } = open('production-team', '/tasks');
    await user.click(await screen.findByRole('button', { name: 'Submit Worker assignment WP-000002' }));
    await waitFor(() => expect(window.location.pathname).toBe('/tasks/assignment/WP-000002'));
    expect(await screen.findByRole('heading', { name: 'Submit Worker assignment' })).toBeInTheDocument();
    expect(screen.getByText('Drop the Excel assignment file here')).toBeInTheDocument();
    expect(screen.getByText('No file yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit valid rows' })).toBeDisabled();
  });

  it('BPA148_submitValidRowsUploadsTheChosenFileAndShowsTheResult', async () => {
    const { user } = open('production-team', '/tasks/assignment/WP-000002');
    const file = new File(['xlsx'], 'assignment_WP-000002.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await user.upload(await screen.findByLabelText('Assignment file', { selector: 'input' }), file);
    await user.click(await screen.findByRole('button', { name: 'Submit valid rows' }));
    expect(await screen.findByText('2 rows valid')).toBeInTheDocument();
  });

  it('BPA148_rowValidationShowsValidAndInvalidRowsWithTheirMessage', async () => {
    const { user } = open(
      'production-team',
      '/tasks/assignment/WP-000002',
      result([{ outcome: 'Assigned' }, { outcome: 'Same Worker twice for this Work Pack' }]),
    );
    const file = new File(['xlsx'], 'assignment_WP-000002.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await user.upload(await screen.findByLabelText('Assignment file', { selector: 'input' }), file);
    await user.click(await screen.findByRole('button', { name: 'Submit valid rows' }));
    const section = within(await screen.findByRole('region', { name: 'Row validation' }));
    expect(section.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Row',
      'Badge No.',
      'Name',
      'Result',
      'Message',
    ]);
    const rows = section.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Valid')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Invalid')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Same Worker twice for this Work Pack')).toBeInTheDocument();
    expect(rows[1]).toHaveClass('row--invalid');
  });

  it('BPA148_onlyTheProductionTeamOpensTheSubmitPage', async () => {
    open('supervisor', '/tasks/assignment/WP-000002');
    expect(await screen.findByText(/don't have access/i)).toBeInTheDocument();
  });

  it('BPA146_noTasksAndNoWorkPackWaitingForAFileSaysSoInOneLine', async () => {
    open('production-team', '/tasks', result([]), [wp(4, 'In Progress', 'Assigned', '2026-11-03')]);
    const table = await screen.findByRole('table', { name: 'My tasks' });
    expect(
      await within(table).findByText('No open tasks. Tasks appear here when a Work Pack needs your action.'),
    ).toBeInTheDocument();
  });

  it('BPA146_otherGroupsGetNoWorkPackRowsOnMyTasks', async () => {
    open('ppc-team', '/tasks');
    const table = await screen.findByRole('table', { name: 'My tasks' });
    expect(
      await within(table).findByText('No open tasks. Tasks appear here when a Work Pack needs your action.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit Worker assignment/ })).not.toBeInTheDocument();
  });

  it('BPA146_thereIsNoAssignmentsPageAndNoPill', async () => {
    open('production-team', '/workpacks');
    await screen.findByRole('table', { name: 'Work Packs' });
    expect(screen.queryByRole('link', { name: 'Worker assignments' })).not.toBeInTheDocument();
    cleanup();
    open('production-team', '/workpacks/assignments');
    await screen.findByRole('main');
    expect(screen.queryByRole('heading', { level: 1, name: 'Assignments' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Assignments' })).not.toBeInTheDocument();
  });

  it('BPA146_theUploadIsNotOnMyTasksAnyMore', async () => {
    open('production-team', '/tasks');
    await screen.findByRole('table', { name: 'My tasks' });
    expect(screen.queryByRole('region', { name: 'Assignment file upload' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Assignment files to submit' })).not.toBeInTheDocument();
  });

  it('BPA146_theHeaderCountsTheTasksAndTheWorkPacksWaitingForAFile', async () => {
    open('production-team', '/tasks');
    // two Work Packs wait for a file (one overdue) and there is no task: "2 open · 1 waiting more than 48 h"
    expect(await screen.findByText('2 open · 1 waiting more than 48 h')).toBeInTheDocument();
  });
});
