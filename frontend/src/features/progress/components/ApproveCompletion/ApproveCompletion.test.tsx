import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { ApproveCompletion } from './ApproveCompletion';

// BPA-60: the Approve completion % screen (UserTask_ApproveCompletion). One row per Work Pack with the reported, last locked and hours-based %, the % reported
// by production and the FMS actual hours beside the POC approved hours (information only); PPC changes an approved % (a remark is then required) and approves
// the whole week. The rules are the backend's (CompletionApprovalApiTest); the texts not in Jira are ASSUMPTIONs (plan Q11).
const TASK = '2251799813698000';
const ROWS = [
  {
    workpackNumber: 'WP-000457',
    noReportRow: false,
    reportedPct: 40,
    lastLockedPct: 30,
    hoursBasedPct: 30,
    reportedByProductionPct: 40,
    fmsActualHours: 150,
    approvedHours: 142.5,
    hoursDifference: 7.5,
    approvedPct: 40,
  },
  {
    workpackNumber: 'WP-000461',
    noReportRow: false,
    reportedPct: 100,
    lastLockedPct: 60,
    approvedHours: 20,
    approvedPct: 100,
  },
  { workpackNumber: 'WP-000470', noReportRow: true, lastLockedPct: 0, approvedHours: 0, approvedPct: 0 },
];

type Call = { method: string; path: string; body: unknown };
type Options = {
  completeStatus?: number;
  completeDetail?: string;
  weekStatus?: number;
  rows?: unknown[];
  variables?: Record<string, unknown>;
};

function fakeBackend({
  completeStatus = 204,
  completeDetail = '',
  weekStatus = 200,
  rows = ROWS,
  variables = { weekEnding: '2026-11-19' },
}: Options = {}) {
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
        name: 'Approve completion %',
        elementId: 'UserTask_ApproveCompletion',
        processInstanceKey: '2251799813692700',
        creationDate: '2026-11-20T07:00:00Z',
        variables,
        validationMessages: [],
      });
    }
    if (path === '/api/v1/progress-periods/2026-11-19/workpacks') {
      return weekStatus === 200
        ? json(200, { weekEnding: '2026-11-19', basis: 'Physical', workpacks: rows })
        : json(weekStatus, { detail: 'Week not found' });
    }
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
  render(<ApproveCompletion api={apiClient()} taskKey={TASK} onDone={onDone} />);
  if (options.weekStatus === undefined || options.weekStatus === 200) {
    await screen.findByRole('region', { name: 'Work Packs of the week' });
  } else {
    await new Promise((resolve) => setTimeout(resolve, 100)); // the week read has answered 404
  }
  return { ...backend, user, onDone };
}

// BPA-148: the screen shows one Work Pack; the "Work Packs of the week" list chooses it
const choose = (user: ReturnType<typeof userEvent.setup>, workpack: string) =>
  user.click(within(screen.getByRole('region', { name: 'Work Packs of the week' })).getByRole('button', { name: workpack }));

describe('ApproveCompletion', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA148_theWorkPacksOfTheWeekAreInPagesOfTenWithASearchAndAChangedOnlySwitch', async () => {
    const { user } = await renderScreen({
      rows: Array.from({ length: 25 }, (_, i) => ({
        workpackNumber: `WP-8${String(i + 1).padStart(5, '0')}`,
        noReportRow: false,
        reportedPct: 10 + (i % 2) * 10,
        lastLockedPct: 10,
        approvedHours: 5,
        approvedPct: 10 + (i % 2) * 10,
      })),
    });
    const list = screen.getByRole('region', { name: 'Work Packs of the week' });

    expect(within(list).getAllByRole('button', { name: /^WP-8/ })).toHaveLength(10);
    expect(within(list).getByText('25 Work Packs · 12 changed')).toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: 'Next page' }));
    expect(within(list).getByRole('button', { name: 'WP-800011' })).toBeInTheDocument();

    await user.type(within(list).getByRole('searchbox', { name: 'Search Work Packs' }), '800025');
    expect(within(list).getAllByRole('button', { name: /^WP-8/ })).toHaveLength(1);

    await user.clear(within(list).getByRole('searchbox', { name: 'Search Work Packs' }));
    await user.click(within(list).getByRole('checkbox', { name: 'Changed from last week only' }));
    expect(within(list).getAllByRole('button', { name: /^WP-8/ })).toHaveLength(10);
    expect(within(list).getByText('1–10 of 12')).toBeInTheDocument();
  });

  it('BPA148_theWorkPackDetailsAreFoldedAwayUnderTheCompletion', async () => {
    await renderScreen();

    const details = screen.getByText('Work Pack details · WP-000457').closest('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    const completion = screen.getByRole('region', { name: 'Completion' });
    expect(completion.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('BPA60_theScreenShowsTheChosenWorkPackWithItsInformation', async () => {
    const { user } = await renderScreen();

    const info = screen.getByRole('region', { name: 'For information' });
    expect(within(info).getByText('40%')).toBeInTheDocument(); // Reported by production
    expect(within(info).getByText('142.5 h')).toBeInTheDocument(); // Approved hours
    expect(within(info).getByText('150 h')).toBeInTheDocument(); // FMS actual hours
    expect(screen.getByLabelText('This week (%)')).toHaveValue('40');
    const list = screen.getByRole('region', { name: 'Work Packs of the week' });
    expect(within(list).getByText('Reported by production: 40.00%')).toBeInTheDocument();

    await choose(user, 'WP-000470');
    expect(screen.getByLabelText('This week (%)')).toHaveValue('0');
  });

  it('BPA148_requestRetractionIsEnabledOnlyWhereAReasonIsAsked', async () => {
    const { user } = await renderScreen();
    const checks = screen.getByRole('complementary', { name: 'Checks' });
    for (const name of ['Previous week locked', 'Not above 100%', 'Not below last week', 'Remark']) {
      expect(within(checks).getByText(name)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Request retraction' })).toBeDisabled();

    const input = screen.getByLabelText('This week (%)');
    await user.clear(input);
    await user.type(input, '25');
    expect(screen.getByRole('button', { name: 'Request retraction' })).toBeEnabled();
  });

  it('BPA60_approvingWithoutChangesSendsEveryWorkPack', async () => {
    const { user, calls, onDone } = await renderScreen();

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls.find((c) => c.path === `/api/v1/tasks/${TASK}/complete`)?.body).toEqual({
      variables: {
        completionApprovals: [
          { workpackNumber: 'WP-000457', approvedPct: 40 },
          { workpackNumber: 'WP-000461', approvedPct: 100 },
          { workpackNumber: 'WP-000470', approvedPct: 0 },
        ],
      },
    });
  });

  it('BPA60_aChangedPercentNeedsARemarkBeforeTheCallIsMade', async () => {
    const { user, calls, onDone } = await renderScreen();
    const input = screen.getByLabelText('This week (%)');

    await user.clear(input);
    await user.type(input, '38');
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText('A remark is required when the approved % differs from the reported %')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/complete'))).toBe(false);
    expect(onDone).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Remark'), 'FMS double-counted cutting');
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const sent = calls.find((c) => c.path === `/api/v1/tasks/${TASK}/complete`)?.body as {
      variables: { completionApprovals: Array<Record<string, unknown>> };
    };
    expect(sent.variables.completionApprovals[0]).toEqual({
      workpackNumber: 'WP-000457',
      approvedPct: 38,
      remark: 'FMS double-counted cutting',
    });
  });

  it('BPA60_aPercentWithThreeDecimalsIsRefusedOnTheScreen', async () => {
    const { user, calls } = await renderScreen();
    const input = screen.getByLabelText('This week (%)');

    await user.clear(input);
    await user.type(input, '38.125');
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText('Completion % can have at most 2 decimal places')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/complete'))).toBe(false);
  });

  it('BPA60_theServersRefusalIsShown', async () => {
    const detail = 'Week ending 12-Nov-2026 must be locked first';
    const { user, onDone } = await renderScreen({ completeStatus: 409, completeDetail: detail });

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText(detail)).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });
});

// QA review of BPA-60: a week that cannot be loaded must not look like "no approvals".
describe('ApproveCompletion, a week that cannot be loaded', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA60_aWeekThatCannotBeLoadedBlocksCompletion', async () => {
    const { user, calls, onDone } = await renderScreen({ weekStatus: 404 });

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText('The week could not be loaded')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/complete'))).toBe(false);
    expect(onDone).not.toHaveBeenCalled();
  });
});

// BPA-63: a retraction reason where the approved % is below last week's locked %, and the Project Manager's decline shown back to PPC (plan Q5: a field on the
// read model, retractionDeclinedReason). The texts are Jira's; the backend checks them again (RetractionApiTest).
describe('ApproveCompletion, retractions', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA63_decreaseWithoutReasonIsRefused', async () => {
    const { user, calls, onDone } = await renderScreen();
    const input = screen.getByLabelText('This week (%)');
    expect(screen.queryByLabelText('Retraction reason')).not.toBeInTheDocument();

    await user.clear(input);
    await user.type(input, '25');
    await user.type(screen.getByLabelText('Remark'), 'FMS double-counted cutting');
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(
      await screen.findByText('A retraction reason is required when completion falls below last week (30%)'),
    ).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/complete'))).toBe(false);
    expect(onDone).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Retraction reason'), 'FMS double-counted cutting');
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const sent = calls.find((c) => c.path === `/api/v1/tasks/${TASK}/complete`)?.body as {
      variables: { completionApprovals: Array<Record<string, unknown>> };
    };
    expect(sent.variables.completionApprovals[0]).toEqual({
      workpackNumber: 'WP-000457',
      approvedPct: 25,
      remark: 'FMS double-counted cutting',
      retractionReason: 'FMS double-counted cutting',
    });
    expect(sent.variables.completionApprovals[1]).toEqual({ workpackNumber: 'WP-000461', approvedPct: 100 });
  });

  it('BPA63_retractionDeclinedGoesBackToPpc', async () => {
    const declined = {
      ...ROWS[0],
      approvedPct: 25,
      remark: 'FMS double-counted cutting',
      retractionDeclinedReason: 'Recheck with FMS first',
    };
    await renderScreen({ rows: [declined, ROWS[1], ROWS[2]] });

    expect(screen.getByText('Retraction declined: Recheck with FMS first')).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'Work Packs of the week' });
    expect(within(list).getAllByText('Declined')).toHaveLength(1);
  });
});

// QA review of BPA-63: where an Approved retraction already holds for the stored %, no reason is asked for (the server decides the same). Written after the code.
describe('ApproveCompletion, an approved retraction', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA63_anApprovedRetractionNeedsNoNewReason', async () => {
    const approved = { ...ROWS[0], approvedPct: 25, remark: 'FMS double-counted cutting', retractionApproved: true };
    const { user, calls, onDone } = await renderScreen({ rows: [approved, ROWS[1], ROWS[2]] });

    expect(screen.queryByLabelText('Retraction reason')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const sent = calls.find((c) => c.path === `/api/v1/tasks/${TASK}/complete`)?.body as {
      variables: { completionApprovals: Array<Record<string, unknown>> };
    };
    expect(sent.variables.completionApprovals[0]).toEqual({
      workpackNumber: 'WP-000457',
      approvedPct: 25,
      remark: 'FMS double-counted cutting',
    });
  });
});

// BPA-66: when the Project Manager sends the week back to PPC (target Progress), the Approve completion screen shows "Week sent back: <reason>" (the story's text).
// The notice is shown only for a Progress send-back: the variables are on the task's read allow-list. Written before the code.
describe('ApproveCompletion, a week sent back', () => {
  const REASON = 'WP-000461 cannot be 100%: punch list open';

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA66_changesRequestedGoBackToPpc', async () => {
    await renderScreen({
      variables: {
        weekEnding: '2026-11-19',
        weekDecision: 'ChangesRequested',
        weekChangeTarget: 'Progress',
        weekDecisionReason: REASON,
      },
    });

    expect(await screen.findByText(`Week sent back: ${REASON}`)).toBeInTheDocument();
  });

  it('noNoticeForAWeekThatWasNotSentBack', async () => {
    await renderScreen();

    expect(screen.queryByText(/Week sent back/)).not.toBeInTheDocument();
  });

  it('noNoticeForASendBackToCostReview', async () => {
    await renderScreen({
      variables: {
        weekEnding: '2026-11-19',
        weekDecision: 'ChangesRequested',
        weekChangeTarget: 'CostReview',
        weekDecisionReason: 'Explain the spool rework cost',
      },
    });

    expect(screen.queryByText(/Week sent back/)).not.toBeInTheDocument();
  });
});
