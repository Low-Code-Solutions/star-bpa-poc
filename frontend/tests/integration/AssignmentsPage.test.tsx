import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-146 CP6 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-146.md, rows G1 to G8, G12, A15): the Assignments page of the Production Team matches docs/ui-prototype: the tool pill "Worker assignments"
// on the Work Packs page, the page "Assignments" (sub-title, search, a table of the scheduled Work Packs with their assignment, an icon action), the form "Submit Worker assignment" with the Checks aside and
// the hand-off "<WP>: n Workers assigned; Digital Time sheets ready. Next step: Supervisor.". Not built (no endpoint, said in the plan): "File history" (G9) and "Replace file" (G10). The upload, its result and the
// all-or-none rule are the Stories' (BPA-12, BPA-13, C-E).
const json = (status: number, body: unknown, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });

const wp = (
  n: number,
  status: string,
  assignmentState: string | null,
  start: string | null = '2026-11-03',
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
  plannedEndDate: start ? '2026-11-06' : null,
  approvedPct: null,
  approvedWeekEnding: null,
  earnedManhours: null,
});

const ROWS = [
  wp(1, 'Draft', null, null),
  wp(2, 'Released', 'AwaitingFile'),
  wp(3, 'Released', null, '2026-11-04', 'PRJ-140'),
  wp(4, 'In Progress', 'Assigned'),
  wp(5, 'Released', 'Assigning'),
  wp(6, 'Released', null, null), // not scheduled: no start date, so not listed
];

const result = (rows: Array<{ outcome: string; workpackNumber?: string }>) => ({
  id: '3f0c7a52-9e1c-4d6e-8d52-0a1b2c3d4e5f',
  fileName: 'assignment_WP-000002.xlsx',
  receivedAt: '2026-11-02T06:00:00Z',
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
  rows: unknown[] = ROWS,
  uploaded: unknown = result([{ outcome: 'Assigned' }, { outcome: 'Assigned' }]),
) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/api/v1/workpacks') return json(200, rows);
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

const numbers = () =>
  within(screen.getByRole('table', { name: 'Assignments' }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0].textContent);

const choose = async (user: ReturnType<typeof userEvent.setup>) => {
  const file = new File(['xlsx'], 'assignment_WP-000002.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  await user.upload(await screen.findByLabelText('Assignment file'), file);
  await user.click(screen.getByRole('button', { name: 'Upload' }));
};

const checkLabels = () =>
  within(screen.getByRole('complementary', { name: 'Checks' }))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('strong')?.textContent);

describe('BPA-146 the Assignments page matches the prototype', () => {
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

  it('BPA146_theWorkerAssignmentsPillIsTheProductionTeamsAndGoesToThePage', async () => {
    open('production-team', '/workpacks');
    const pill = await screen.findByRole('link', { name: 'Worker assignments' });
    expect(pill).toHaveAttribute('href', '/workpacks/assignments');
    expect(pill).toHaveClass('tool-pill');
  });

  it.each(['ppc-team', 'time-method-analyst', 'production-planner', 'project-engineer'])(
    'BPA146_noWorkerAssignmentsPillFor_%s',
    async (group) => {
      open(group, '/workpacks');
      await screen.findByRole('table', { name: 'Work Packs' });
      expect(screen.queryByRole('link', { name: 'Worker assignments' })).not.toBeInTheDocument();
    },
  );

  it('BPA146_anotherGroupOnTheRouteSeesTheAccessPage', async () => {
    open('ppc-team', '/workpacks/assignments');
    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
  });

  it('BPA146_thePageHasTheTitleTheSubtitleAndTheSearch', async () => {
    open('production-team', '/workpacks/assignments');
    expect(await screen.findByRole('heading', { level: 1, name: 'Assignments' })).toBeInTheDocument();
    expect(screen.getByText('Submit a Worker assignment file')).toBeInTheDocument(); // ASSUMPTION: the prototype adds "or replace", which is not built (no endpoint)
    expect(await screen.findByRole('searchbox', { name: 'Search Work Packs' })).toHaveAttribute(
      'placeholder',
      'Search Work Packs',
    );
  });

  it('BPA146_theTableListsTheScheduledWorkPacksWithTheirAssignment', async () => {
    open('production-team', '/workpacks/assignments');
    await screen.findByRole('table', { name: 'Assignments' });
    await waitFor(() => expect(numbers()).toEqual(['WP-000002', 'WP-000003', 'WP-000004', 'WP-000005']));
    const table = screen.getByRole('table', { name: 'Assignments' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Work Pack', 'Project', 'Start', 'Assignment', 'Action']);
    const cell = (n: string) => within(within(table).getByText(n).closest('tr')!).getAllByRole('cell')[3];
    expect(cell('WP-000002')).toHaveTextContent('Not submitted');
    expect(cell('WP-000003')).toHaveTextContent('Not submitted'); // no assignment state at all
    expect(cell('WP-000004')).toHaveTextContent('Assigned');
    expect(cell('WP-000005')).toHaveTextContent('Assigning');
    expect(within(table).getByText('03-Nov-2026', { selector: 'tr:nth-child(1) td' })).toBeInTheDocument();
  });

  it('BPA146_aNotSubmittedRowHasASubmitFileIconActionAndTheOthersHaveView', async () => {
    open('production-team', '/workpacks/assignments');
    const table = await screen.findByRole('table', { name: 'Assignments' });
    const submit = await within(table).findByRole('button', { name: 'Submit file WP-000002' });
    expect(submit).toHaveAttribute('title', 'Submit file');
    expect(submit).toHaveClass('row-action--icon');
    expect(submit.querySelector('svg')).not.toBeNull();
    expect(within(table).getByRole('link', { name: 'View WP-000004' })).toHaveAttribute('title', 'View');
    expect(within(table).queryByRole('button', { name: /Replace file/ })).not.toBeInTheDocument();
  });

  it('BPA146_theSearchMatchesAnyCell', async () => {
    const { user } = open('production-team', '/workpacks/assignments');
    await screen.findByRole('table', { name: 'Assignments' });
    await user.type(screen.getByRole('searchbox', { name: 'Search Work Packs' }), 'PRJ-140');
    await waitFor(() => expect(numbers()).toEqual(['WP-000003']));
  });

  it('BPA146_theListPagesTenRowsAtATime', async () => {
    open(
      'production-team',
      '/workpacks/assignments',
      Array.from({ length: 12 }, (_, i) => wp(i + 1, 'Released', 'AwaitingFile')),
    );
    await screen.findByRole('table', { name: 'Assignments' });
    await waitFor(() => expect(numbers()).toHaveLength(10));
    expect(screen.getByText('1–10 of 12')).toBeInTheDocument();
  });

  it('BPA146_submitFileOpensTheFormForThatWorkPackAndCancelClosesIt', async () => {
    const { user } = open('production-team', '/workpacks/assignments');
    await user.click(await screen.findByRole('button', { name: 'Submit file WP-000002' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Submit Worker assignment' })).toBeInTheDocument();
    expect(screen.getByText('WP-000002 · PRJ-139 · start 03-Nov-2026')).toBeInTheDocument();
    expect(screen.getByLabelText('Assignment file')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('table', { name: 'Assignments' })).toBeInTheDocument();
  });

  it('BPA146_theChecksStartWithNoFileAndFollowTheRowsOfTheResult', async () => {
    const { user } = open('production-team', '/workpacks/assignments');
    await user.click(await screen.findByRole('button', { name: 'Submit file WP-000002' }));
    expect(checkLabels()).toEqual(['No file yet', '0 rows valid', '0 rows rejected']);
    const aside = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(aside).getByText('No file yet').closest('li')).toHaveAttribute('data-state', 'fail');
    expect(within(aside).getByText('Upload the Excel file')).toBeInTheDocument();
  });

  it('BPA146_aFileWithValidRowsShowsThemPassedAndHandsOffToTheSupervisor', async () => {
    const { user } = open('production-team', '/workpacks/assignments');
    await user.click(await screen.findByRole('button', { name: 'Submit file WP-000002' }));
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
      '/workpacks/assignments',
      ROWS,
      result([{ outcome: 'Worker not in worker master data' }, { outcome: 'Worker listed twice for this Work Pack' }]),
    );
    await user.click(await screen.findByRole('button', { name: 'Submit file WP-000002' }));
    await choose(user);
    await waitFor(() => expect(checkLabels()).toEqual(['assignment_WP-000002.xlsx', '0 rows valid', '2 rows rejected']));
    const aside = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(aside).getByText('2 rows rejected').closest('li')).toHaveAttribute('data-state', 'fail');
    expect(within(aside).getByText('They get no Journal Line or time sheet; fix them and resend')).toBeInTheDocument();
    expect(screen.queryByText(/Workers assigned/)).not.toBeInTheDocument();
  });

  it('BPA146_rowsStillPendingHandOffNothingUntilTheyAreDecided', async () => {
    const { user } = open(
      'production-team',
      '/workpacks/assignments',
      ROWS,
      result([{ outcome: 'Pending' }, { outcome: 'Pending' }]),
    );
    await user.click(await screen.findByRole('button', { name: 'Submit file WP-000002' }));
    await choose(user);
    await waitFor(() => expect(checkLabels()).toEqual(['assignment_WP-000002.xlsx', '0 rows valid', '0 rows rejected']));
    expect(screen.queryByText(/Workers assigned/)).not.toBeInTheDocument();
  });

  it('BPA146_oneValidRowSaysOneWorker', async () => {
    const { user } = open('production-team', '/workpacks/assignments', ROWS, result([{ outcome: 'Assigned' }]));
    await user.click(await screen.findByRole('button', { name: 'Submit file WP-000002' }));
    await choose(user);
    expect(
      await screen.findByText('WP-000002: 1 Worker assigned; Digital Time sheets ready. Next step: Supervisor.'),
    ).toBeInTheDocument();
  });

  it('BPA146_theUploadLeftMyTasks', async () => {
    open('production-team', '/tasks');
    await screen.findByRole('heading', { level: 1, name: 'My tasks' });
    expect(screen.queryByRole('region', { name: 'Assignment file upload' })).not.toBeInTheDocument();
  });
});
