import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-137: loading, no-data and error states (docs/ui-prototype/90-State-loading.html, 91-State-no-data.html, 92-State-error.html; plan
// intent/BPA-124-portal-ui-and-navigation/plans/BPA-137.md). The screen under test is My tasks (/tasks), which reads GET /api/v1/tasks; the fetch is a stub, as in
// Navigation.test.tsx. The template writes "couldn’t" with a curly apostrophe (the Gherkin has a straight one; plan Q1), so the test asserts the template's text.
const BOOK = {
  key: '2251799813692500',
  name: 'Book hours',
  elementId: 'UserTask_BookHours',
  processInstanceKey: '2251799813692400',
  workpackNumber: 'WP-000457',
  creationDate: '2026-11-17T06:00:00Z',
};

const ROW = {
  workpackNumber: 'WP-001201',
  activityRef: 'A-2201',
  drawingRef: 'DWG-121',
  departmentRef: 'Fabrication',
  projectRef: 'PRJ-139',
  status: 'In Progress',
  assignmentState: 'Assigned',
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  approvedPct: 30,
  approvedWeekEnding: '2026-11-12',
  earnedManhours: 150,
};

const ERROR_TITLE = 'We couldn’t load your data.';
const LOADING_TEXT = 'Loading the latest approved data…';

type Answer = () => Promise<Response> | Response;

function json(status: number, body: unknown, type = 'application/json') {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });
}

/** A fetch stub: /me and /me/projects answer at once; `tasks` and `workpacks` answer through the given functions (called once per request). */
function fakeBackend(groups: string[], answers: { tasks?: Answer; workpacks?: Answer; timesheets?: Answer }) {
  const calls = { tasks: 0, workpacks: 0 };
  const fetchMock = vi.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    if (path === '/api/v1/me') {
      return json(200, { username: groups[0], groups });
    }
    if (path === '/api/v1/me/projects') {
      return json(200, [{ projectRef: 'PRJ-139' }]);
    }
    if (path === '/api/v1/tasks' && answers.tasks) {
      calls.tasks += 1;
      return answers.tasks();
    }
    if (path === '/api/v1/me/dashboard/time-sheets' && answers.timesheets) {
      return answers.timesheets();
    }
    if (path === '/api/v1/workpacks' && answers.workpacks) {
      calls.workpacks += 1;
      return answers.workpacks();
    }
    return json(200, []);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

function open(path: string) {
  window.history.pushState({}, '', path);
  render(<App />);
}

const serverError = () => json(500, { status: 500, title: 'Internal Server Error', detail: 'boom' }, 'application/problem+json');

describe('BPA-137 loading, no-data and error states', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA137_loading', async () => {
    fakeBackend(['supervisor'], { tasks: () => new Promise<Response>(() => {}) });
    open('/tasks');

    const busy = await screen.findByLabelText('Loading data');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy.children).toHaveLength(6);
    expect(await screen.findByText(LOADING_TEXT)).toHaveAttribute('role', 'status');
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    expect(screen.queryByText(/open ·/)).not.toBeInTheDocument();
  });

  it('BPA137_noData', async () => {
    fakeBackend(['project-engineer'], { tasks: () => json(200, []) });
    open('/tasks');

    // BPA-146 (Ahsan, 4 Dec 2026): My tasks says an empty list in one line inside its table; the "No data for this selection" card is for lists that have filters
    expect(await screen.findByText('No open tasks. Tasks appear here when a Work Pack needs your action.')).toBeInTheDocument();
    expect(screen.queryByText('No data for this selection')).not.toBeInTheDocument();
    // Clear all filters belongs to a page that has filters (plan D17); My tasks has none, so the button is absent.
    expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument();
  });

  it('BPA137_error', async () => {
    fakeBackend(['supervisor'], { tasks: serverError });
    open('/tasks');

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(ERROR_TITLE)).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    // No figure of any kind: not "0 open", not an empty-list text, not a task.
    expect(screen.queryByText(/open ·/)).not.toBeInTheDocument();
    expect(screen.queryByText('No open tasks')).not.toBeInTheDocument();
    expect(screen.queryByText('No data for this selection')).not.toBeInTheDocument();
  });

  it('BPA137_tryAgain', async () => {
    const answers: Answer[] = [serverError, () => json(200, [BOOK])];
    const calls = fakeBackend(['supervisor'], { tasks: () => (answers.shift() ?? answers[0] ?? serverError)() });
    open('/tasks');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: /Book hours WP-000457/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(calls.tasks).toBeGreaterThanOrEqual(2);
  });

  // Review fix (qa-reviewer, 30 Nov): after "Try again" on Time sheets the skeleton shows while the request is out, not the old error.
  it('BPA137_timesheetsTryAgainShowsLoadingWhilePending', async () => {
    let n = 0;
    // BPA-146: the Time sheets page has one table, the real read of the time sheet lines; its error state and "Try again" are the ones tested
    fakeBackend(['supervisor'], {
      timesheets: () => (n++ === 0 ? serverError() : new Promise<Response>(() => {})),
    });
    open('/timesheets');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByLabelText('Loading data')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  // Extras (plan section 2): the same states on the Work Packs list, and no old rows under an error.
  it('BPA137_workPacksListShowsNoOldRowsUnderAnError', async () => {
    let n = 0;
    fakeBackend(['production-planner'], { workpacks: () => (n++ < 1 ? json(200, [ROW]) : serverError()) });
    open('/workpacks');

    expect(await screen.findByText('WP-001201')).toBeInTheDocument();
    // BPA-148: the Week ending control left the list (the date range works on the rows read), so the list reads again when it is opened again: to Schedule and back
    fireEvent.click(screen.getByRole('link', { name: 'Schedule' }));
    await screen.findByRole('heading', { level: 1, name: 'Schedule' });
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Work Packs' }));

    expect(await screen.findByText(ERROR_TITLE)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('WP-001201')).not.toBeInTheDocument());
  });

  it('BPA137_workPacksListNoData', async () => {
    fakeBackend(['production-planner'], { workpacks: () => json(200, []) });
    open('/workpacks');

    expect(await screen.findByText('No data for this selection')).toBeInTheDocument();
    expect(screen.queryByText('No Work Packs')).not.toBeInTheDocument();
  });
});
