import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { ApproveWeeklyProgress } from './ApproveWeeklyProgress';

// BPA-66: the Approve weekly progress screen (UserTask_ApproveWeeklyProgress, group project-manager). Per Work Pack the approved % and last week's %; per activity the
// Earned man-hours; the week's man-hour and cost alerts with the Cost Controller's remarks; for a Work Pack approved at 100% its unsent (Draft, Returned) lines, information
// only. The Project Manager approves the week or requests changes (target Progress or Cost review, reason required). The rules are the backend's (WeekApprovalApiTest);
// the widget texts are ASSUMPTIONs of the plan except "Reason is required" and the alert and remark texts of the story.
const TASK = '2251799813699900';
const WORKPACKS = {
  weekEnding: '2026-11-19',
  basis: 'Physical',
  workpacks: [
    { workpackNumber: 'WP-000457', noReportRow: false, lastLockedPct: 30, approvedHours: 142.5, approvedPct: 40 },
    {
      workpackNumber: 'WP-000461',
      noReportRow: false,
      lastLockedPct: 60,
      approvedHours: 20,
      approvedPct: 100,
      unsentLines: [
        { employeeRef: 'E1021', workDate: '2026-11-16', phase: 'Cutting', hours: 8, status: 'Draft' },
        { employeeRef: 'E1099', workDate: '2026-11-17', phase: 'Welding', hours: 6, status: 'Returned' },
      ],
    },
  ],
};
const EARNED = {
  weekEnding: '2026-11-19',
  activities: [
    {
      activityRef: 'A-2201',
      activityName: 'Fabricate spools',
      actualPct: 50,
      budgetedUnits: 1200,
      earnedManhours: 600,
      lastLockedEarnedManhours: 360,
      weekIncrease: 240,
    },
  ],
};
const CBS = {
  weekEnding: '2026-11-19',
  noCbsManhours: 0,
  cbs: [
    {
      cbsCodeRef: 'CBS-139-PIP-01',
      actualManhours: 1200,
      currentForecastManhours: 1000,
      etc: -200,
      variancePct: 20,
      result: 'OVER_15_PCT',
      alert: true,
      actualCost: 300000,
      revisedBudgetCost: 250000,
      costVariancePct: 20,
      costResult: 'OVER_10_PCT',
      costAlert: true,
      remark: 'Rework on spools',
    },
    { cbsCodeRef: 'CBS-140-STR-01', actualManhours: 50, result: 'NO_FORECAST', alert: false, costAlert: false },
  ],
};

type Call = { method: string; path: string; body: unknown };
type Options = { completeStatus?: number; completeDetail?: string; workpacks?: unknown; earned?: unknown };

function fakeBackend({ completeStatus = 204, completeDetail = '', workpacks = WORKPACKS, earned = EARNED }: Options = {}) {
  const calls: Call[] = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchMock = vi.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    const body =
      input.method === 'GET'
        ? null
        : await input
            .clone()
            .text()
            .then((t) => (t ? JSON.parse(t) : null));
    calls.push({ method: input.method, path, body });
    if (path === `/api/v1/tasks/${TASK}`) {
      return json(200, {
        key: TASK,
        name: 'Approve weekly progress',
        elementId: 'UserTask_ApproveWeeklyProgress',
        processInstanceKey: '2251799813692900',
        creationDate: '2026-11-20T07:00:00Z',
        variables: { weekEnding: '2026-11-19' },
        validationMessages: [],
      });
    }
    if (path === '/api/v1/progress-periods/2026-11-19/workpacks') return json(200, workpacks);
    if (path === '/api/v1/progress-periods/2026-11-19/earned-manhours') return json(200, earned);
    if (path === '/api/v1/progress-periods/2026-11-19/cbs-actuals') return json(200, CBS);
    if (path === `/api/v1/tasks/${TASK}/complete`) {
      return completeStatus === 204 ? new Response(null, { status: 204 }) : json(completeStatus, { detail: completeDetail });
    }
    return json(404, {});
  });
  return { fetchMock, calls };
}

async function renderScreen(options: Options = {}) {
  const backend = fakeBackend(options);
  vi.stubGlobal('fetch', backend.fetchMock);
  const user = userEvent.setup();
  const onDone = vi.fn();
  render(<ApproveWeeklyProgress api={apiClient()} taskKey={TASK} onDone={onDone} />);
  await screen.findAllByText(/^WP-0004(57|61)$/);
  return { ...backend, user, onDone };
}

const rowOf = (text: string) => screen.getByText(text).closest('tr') as HTMLElement;
const completeCall = (calls: Call[]) => calls.find((c) => c.path === `/api/v1/tasks/${TASK}/complete`);

describe('ApproveWeeklyProgress', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA148_theWorkPackProgressTableIsInPagesOfTen', async () => {
    const rows = [
      ...WORKPACKS.workpacks,
      ...Array.from({ length: 23 }, (_, i) => ({
        workpackNumber: `WP-0005${String(i).padStart(2, '0')}`,
        noReportRow: false,
        lastLockedPct: 10,
        approvedHours: 5,
        approvedPct: 20,
      })),
    ];
    const { user } = await renderScreen({ workpacks: { ...WORKPACKS, workpacks: rows } });
    const table = screen.getByRole('table', { name: 'Completion % of the week' });

    expect(within(table).getAllByRole('row')).toHaveLength(11); // the head and ten Work Packs
    expect(within(table).queryByText('WP-000510')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Next page' }));

    expect(within(table).getByText('WP-000508')).toBeInTheDocument();
    expect(within(table).queryByText('WP-000457')).toBeNull();
    expect(screen.getByText('11–20 of 25')).toBeInTheDocument();
  });

  it('BPA148_theEarnedManhoursByActivityTableIsInPagesOfTen', async () => {
    const { user } = await renderScreen({
      earned: {
        weekEnding: '2026-11-19',
        activities: Array.from({ length: 14 }, (_, i) => ({
          activityRef: `A-${3000 + i}`,
          activityName: `Activity ${i + 1}`,
          actualPct: 50,
          budgetedUnits: 100,
          earnedManhours: 50,
          lastLockedEarnedManhours: 45,
          weekIncrease: 5,
        })),
      },
    });
    const table = await screen.findByRole('table', { name: 'Earned man-hours' });

    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(11));
    expect(within(table).queryByText(/A-3010/)).toBeNull();

    await user.click(within(table.closest('section') as HTMLElement).getByRole('button', { name: 'Next page' }));

    expect(within(table).getByText(/A-3010/)).toBeInTheDocument();
    expect(within(table).queryByText(/A-3000/)).toBeNull();
  });

  it('BPA66_weekShowsAlertsAndRemarks', async () => {
    await renderScreen();

    const row = await screen.findByText('CBS-139-PIP-01').then((cell) => cell.closest('tr') as HTMLElement);
    expect(within(row).getByText('Man-hours 20% over forecast · cost 20% over budget')).toBeInTheDocument();
    expect(within(row).getByText('Rework on spools')).toBeInTheDocument();
    expect(within(rowOf('WP-000457')).getByText('40%')).toBeInTheDocument(); // this week
    expect(within(rowOf('WP-000457')).getByText('30%')).toBeInTheDocument(); // last week
    expect(
      within(await screen.findByText('A-2201 Fabricate spools').then((cell) => cell.closest('tr') as HTMLElement)).getByText(
        '600 h',
      ),
    ).toBeInTheDocument();
  });

  it('BPA66_changesNeedAReason', async () => {
    const { user, calls, onDone } = await renderScreen();

    await user.click(screen.getByRole('button', { name: 'Send back' }));

    expect(await screen.findByText('Reason is required')).toBeInTheDocument();
    expect(completeCall(calls)).toBeUndefined();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('approvingSendsExactlyTheWriteList', async () => {
    const { user, calls, onDone } = await renderScreen();

    await user.click(screen.getByRole('button', { name: 'Approve and lock' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(completeCall(calls)?.body).toEqual({ variables: { weekDecision: 'Approved' } });
  });

  it('aSendBackToCostReviewSendsTargetAndReason', async () => {
    const { user, calls, onDone } = await renderScreen();

    await user.selectOptions(screen.getByLabelText('Send back to'), 'CostReview');
    await user.type(screen.getByLabelText('Reason (required to send back)'), 'Explain the spool rework cost');
    await user.click(screen.getByRole('button', { name: 'Send back' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(completeCall(calls)?.body).toEqual({
      variables: {
        weekDecision: 'ChangesRequested',
        weekChangeTarget: 'CostReview',
        weekDecisionReason: 'Explain the spool rework cost',
      },
    });
  });

  it('BPA148_theChecksAndTheThreeButtonsAreDrawn', async () => {
    await renderScreen();

    const checks = screen.getByRole('complementary', { name: 'Checks' });
    for (const text of [
      'All completion % approved',
      'No open retraction',
      'Approver is not the user who approved the %',
      '1 CBS alert',
    ]) {
      expect(within(checks).getByText(text)).toBeInTheDocument();
    }
    for (const name of ['Approve and lock', 'Send back', 'Cancel']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByLabelText('Send back to')).toHaveValue('Progress');
  });

  it('theUnsentLinesOfAWorkPackAt100AreListed', async () => {
    await renderScreen();

    const table = screen.getByRole('table', { name: 'Unsent hours of WP-000461 (approved at 100%)' });
    expect(within(table).getByText('E1021')).toBeInTheDocument();
    expect(within(table).getByText('Draft')).toBeInTheDocument();
    expect(within(table).getByText('E1099')).toBeInTheDocument();
    expect(within(table).getByText('Returned')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /Unsent hours of WP-000457/ })).not.toBeInTheDocument();
  });

  it('theServersRefusalIsShown', async () => {
    const { user, onDone } = await renderScreen({
      completeStatus: 409,
      completeDetail: 'You cannot approve a week whose progress you approved',
    });

    await user.click(screen.getByRole('button', { name: 'Approve and lock' }));

    expect(await screen.findByText('You cannot approve a week whose progress you approved')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });

  // BPA-67 (scenario 9): the Project Manager sees the unsent hours of a Work Pack at 100% before approving, in the story's words. The send-back itself is the backend's
  // (WeekLockApiTest). The summary line is the sum of the Work Pack's unsent lines; the table with the lines stays below it.
  it('BPA67_sentBackWeekLeavesWorkPackInProgress', async () => {
    const workpacks = {
      weekEnding: '2026-11-19',
      basis: 'Physical',
      workpacks: [
        {
          workpackNumber: 'WP-000461',
          noReportRow: false,
          lastLockedPct: 60,
          approvedHours: 20,
          approvedPct: 100,
          unsentLines: [{ employeeRef: 'E1021', workDate: '2026-11-16', phase: 'Cutting', hours: 6, status: 'Draft' }],
        },
      ],
    };
    await renderScreen({ workpacks });

    expect(screen.getByText('WP-000461: 6 h not sent')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Unsent hours of WP-000461 (approved at 100%)' })).toBeInTheDocument();
  });
});
