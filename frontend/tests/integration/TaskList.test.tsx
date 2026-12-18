import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { setRetryMs, TaskList } from '@/features/tasks';
import { StartWorkPack } from '@/features/workpacks';

const START = (projectRef: string) => ({ route: { pathname: '/tasks', state: { startProject: projectRef } } }); // BPA-146: the Create Work Pack pill of the Work Packs list sends the project here

// BPA-6 portal flow (review finding): the Analyst starts a request, completes the Create Work Pack screen, the save step
// rejects it and the task comes back under a new key; the portal reopens it with the messages and the data entered. Then the
// corrected data is saved. The backend is a fetch stub that behaves like WorkPackApiTest shows the real one does.
const INSTANCE = '2251799813690086';
const FIRST = '2251799813690093';
const RETURNED = '2251799813690118';

const ENTERED = {
  activityRef: 'A-2201',
  drawingRef: 'DWG-118',
  departmentRef: 'Fabrication',
  completionDate: '2026-11-30',
  phases: [
    { phase: 'Cutting', manhours: 150 },
    { phase: 'Cutting', manhours: 50 },
  ],
  materials: [{ materialRef: 'MAT-PIPE-06', phase: 'Cutting' }],
};

// options.projects: what GET /api/v1/me/projects lists (BPA-77); options.refuse: projects the start answers 403 for (BPA-78: assignment removed after the list was read)
function fakeBackend(options: { projects?: string[]; refuse?: string[] } = {}) {
  const projects = options.projects ?? ['PRJ-139'];
  const refuse = options.refuse ?? [];
  const started: Array<{ projectRef?: string }> = [];
  let open: string[] = [];
  const completed: Array<{ key: string; variables: Record<string, unknown> }> = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const summary = (key: string) => ({
    key,
    name: 'Create Work Pack',
    elementId: 'UserTask_CreateWorkPack',
    processInstanceKey: INSTANCE,
    creationDate: '2026-10-21T06:00:00Z',
  });
  const fetchMock = vi.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    if (path === '/api/v1/me/projects') {
      return json(
        200,
        projects.map((projectRef) => ({ projectRef })),
      );
    }
    if (path === '/api/v1/workpacks' && input.method === 'POST') {
      const text = await input.clone().text();
      const body = (text ? JSON.parse(text) : {}) as { projectRef?: string };
      started.push(body);
      if (body.projectRef && refuse.includes(body.projectRef)) {
        return new Response(
          JSON.stringify({ status: 403, title: 'Forbidden', detail: `Project ${body.projectRef} is not assigned to you` }),
          { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }
      open = [FIRST];
      return json(201, { processInstanceKey: INSTANCE });
    }
    if (path === '/api/v1/tasks') {
      return json(200, open.map(summary));
    }
    if (path === `/api/v1/tasks/${FIRST}`) {
      return json(200, { ...summary(FIRST), variables: {}, validationMessages: [] });
    }
    if (path === `/api/v1/tasks/${RETURNED}`) {
      return json(200, { ...summary(RETURNED), variables: ENTERED, validationMessages: ['Phase Cutting is listed twice'] });
    }
    const complete = path.match(/^\/api\/v1\/tasks\/(\d+)\/complete$/);
    if (complete) {
      const body = JSON.parse(await input.clone().text());
      completed.push({ key: complete[1], variables: body.variables });
      // The first completion is rejected by the save step: the task comes back under a new key. The second is saved.
      open = complete[1] === FIRST ? [RETURNED] : [];
      return new Response(null, { status: 204 });
    }
    switch (path) {
      case '/api/v1/activities':
        return json(200, [
          {
            activityRef: 'A-2201',
            activityName: 'Synthetic piping module M-01',
            wbsRef: '11031',
            projectRef: 'PRJ-139',
            jobCodeRef: 'JC-139',
          },
        ]);
      case '/api/v1/drawings':
        return json(200, [{ drawingRef: 'DWG-118', title: 'Synthetic drawing 118' }]);
      case '/api/v1/materials':
        return json(200, [{ materialRef: 'MAT-PIPE-06', description: 'Synthetic pipe 6 inch' }]);
      case '/api/v1/departments':
        return json(200, [{ departmentRef: 'Fabrication', name: 'Synthetic Fabrication Department' }]);
      default:
        return json(404, {});
    }
  });
  return { fetchMock, completed, started };
}

describe('TaskList', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-123';
    setRetryMs(10);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-21T06:00:00Z'));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    setRetryMs(500);
  });

  it('reopens a task the save step sent back, with its messages and the data entered', async () => {
    const { fetchMock, completed } = fakeBackend();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<TaskList api={apiClient()} groups={['time-method-analyst']} />, START('PRJ-139'));

    await screen.findByRole('option', { name: /Fabrication/ });
    await user.selectOptions(screen.getByLabelText('Activity'), 'A-2201');
    await user.selectOptions(screen.getByLabelText('Drawing'), 'DWG-118');
    await user.selectOptions(screen.getByLabelText('Department'), 'Fabrication');
    fireEvent.change(screen.getByLabelText('Date to complete'), { target: { value: '2026-11-30' } });
    // changed on purpose (Ahsan, 16 Dec 2026): a phase can be chosen once, so the screen cannot send "Cutting" twice; the fake save step still sends the task back with its canned message and what was entered
    // the screen starts with one blank phase line and one blank material line
    for (const [i, [phase, hours]] of [
      ['Cutting', '150'],
      ['Welding', '50'],
    ].entries()) {
      if (i > 0) await user.click(screen.getByRole('button', { name: 'Add phase' }));
      await user.selectOptions(screen.getByLabelText(`Phase ${i + 1}`), phase);
      await user.type(screen.getByLabelText(`Man hours ${i + 1}`), hours);
    }
    await user.selectOptions(screen.getByLabelText('Material 1'), 'MAT-PIPE-06');
    await user.selectOptions(screen.getByLabelText('Phase for material 1'), 'Cutting');
    await user.click(screen.getByRole('button', { name: 'Save as Draft' }));

    // The returned task opens by itself, showing the save step's message and what was entered.
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Phase Cutting is listed twice')).toBeInTheDocument();
    expect(screen.getByLabelText('Activity')).toHaveValue('A-2201');
    expect(screen.getByLabelText('Date to complete')).toHaveValue('2026-11-30');
    expect(screen.getByLabelText('Man hours 2')).toHaveValue(50);
    expect(completed.map((c) => c.key)).toEqual([FIRST]);

    // Correct the second phase to Welding and its material line; the save goes to the returned task's key.
    await user.selectOptions(screen.getByLabelText('Phase 2'), 'Welding');
    await user.click(screen.getByRole('button', { name: 'Save as Draft' }));

    expect(await screen.findByText('Work Pack created successfully, Next step: Confirm Work Pack')).toBeInTheDocument(); // BPA-148: the text of Ahsan (11 Dec 2026); this fake has no Confirm task, so no number
    expect(completed.map((c) => c.key)).toEqual([FIRST, RETURNED]);
    expect(completed[1].variables.phases).toEqual([
      { phase: 'Cutting', manhours: 150 },
      { phase: 'Welding', manhours: 50 },
    ]);
  }, 15_000); // a long flow (start, fill, reject, reopen, correct); BPA-78 added the Project picker and one more request, so under the full suite's load it passes the default 5 s

  // BPA-78: the Start Work Pack request offers only the user's projects (GET /api/v1/me/projects) and the start carries the project picked. The two BPA78_ names
  // are the two Gherkin scenarios, as in WorkPackProjectScopeApiTest (Jira gives no names, so they follow docs/04).
  it('BPA78_pickerListsOnlyAssignedProjects', async () => {
    const { fetchMock, started } = fakeBackend({ projects: ['PRJ-139'] });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(<StartWorkPack api={apiClient()} onStart={onStart} />);

    const picker = await screen.findByLabelText('Project');
    expect(
      within(picker)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['PRJ-139']);
    expect(within(picker).queryByRole('option', { name: 'PRJ-142' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start Work Pack request' }));
    expect(onStart).toHaveBeenCalledWith('PRJ-139');
    expect(started).toEqual([]); // the picker only chooses; the task list starts the request
  });

  it('BPA78_theStartCarriesTheProjectPicked', async () => {
    const { fetchMock, started } = fakeBackend({ projects: ['PRJ-139'] });
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskList api={apiClient()} groups={['time-method-analyst']} />, START('PRJ-139'));

    await screen.findByRole('option', { name: /Fabrication/ });
    expect(started).toEqual([{ projectRef: 'PRJ-139' }]);
  });

  it('BPA78_apiRejectsUnassignedProject', async () => {
    // the list was read while PRJ-142 was still assigned; the backend now refuses it with 403 and starts nothing
    const { fetchMock, started } = fakeBackend({ projects: ['PRJ-139', 'PRJ-142'], refuse: ['PRJ-142'] });
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskList api={apiClient()} groups={['time-method-analyst']} />, START('PRJ-142'));

    expect(await screen.findByText('Project PRJ-142 is not assigned to you')).toBeInTheDocument();
    expect(started).toEqual([{ projectRef: 'PRJ-142' }]);
    expect(screen.queryByLabelText('Activity')).not.toBeInTheDocument(); // no Create Work Pack screen opened
  });

  it('noProjectMeansNoStart', async () => {
    const { fetchMock, started } = fakeBackend({ projects: [] });
    vi.stubGlobal('fetch', fetchMock);
    render(<StartWorkPack api={apiClient()} onStart={() => undefined} />);

    expect(await screen.findByText('No projects assigned. Ask the PPC Team.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Work Pack request' })).not.toBeInTheDocument();
    expect(started).toEqual([]);
  });

  it('otherGroupsSeeNoStart', async () => {
    const { fetchMock } = fakeBackend();
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskList api={apiClient()} groups={['supervisor']} />);

    expect(await screen.findByText('No open tasks. Tasks appear here when a Work Pack needs your action.')).toBeInTheDocument(); // BPA-146: one line in the table, not the "No data" card
    expect(screen.queryByRole('button', { name: 'Start Work Pack request' })).not.toBeInTheDocument();
    // changed on purpose 16 Dec 2026 (BPA-148): the Projects picker of My tasks reads the user's projects for every group, so the call is no longer a sign of the Start control
  });
});
