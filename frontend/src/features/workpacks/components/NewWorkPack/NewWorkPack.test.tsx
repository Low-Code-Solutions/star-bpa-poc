import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { NewWorkPack } from './NewWorkPack';

// BPA-148 (Ahsan, 11 Dec 2026): the Create Work Pack screen of the prototype (docs/ui-prototype/10-Persona-PPC-tma.html). "Save as Draft" starts the request for the chosen project, waits for the Create Work Pack
// task and completes it with the entered variables, in one go; the save step's messages come back on this screen and a second save completes the same task.
const TASK = '2251799813685612';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let calls: { path: string; method: string; body?: unknown }[] = [];
let afterComplete: 'saved' | 'returned' = 'saved';
let completed = false;

function stub() {
  calls = [];
  completed = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      const body =
        input.method === 'POST'
          ? await input
              .clone()
              .json()
              .catch(() => undefined)
          : undefined;
      calls.push({ path, method: input.method, body });
      switch (path) {
        case '/api/v1/me/projects':
          return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }, { projectRef: 'PRJ-141' }]);
        case '/api/v1/business-date':
          return json(200, { date: '2026-10-21', zone: 'Asia/Riyadh' });
        case '/api/v1/activities':
          return json(200, [
            {
              activityRef: 'A-2201',
              activityName: 'Fabricate deck beams',
              wbsRef: '11031',
              projectRef: 'PRJ-139',
              jobCodeRef: 'JC-139',
              discipline: 'Structural',
            },
            {
              activityRef: 'A-2301',
              activityName: 'Other project',
              wbsRef: '11041',
              projectRef: 'PRJ-140',
              jobCodeRef: 'JC-140',
              discipline: 'Piping',
            },
          ]);
        case '/api/v1/drawings':
          return json(200, [{ drawingRef: 'DWG-118', title: 'Synthetic drawing 118' }]);
        case '/api/v1/materials':
          return json(200, [{ materialRef: 'MAT-PIPE-06', description: 'Synthetic pipe' }]);
        case '/api/v1/departments':
          return json(200, [
            { departmentRef: 'Fabrication', name: 'Fabrication' },
            { departmentRef: 'Assembly', name: 'Assembly' },
            { departmentRef: 'Erection', name: 'Erection' },
          ]);
        case '/api/v1/workpacks':
          return json(201, { processInstanceKey: '77' });
        case '/api/v1/tasks': {
          const open = [
            {
              key: TASK,
              name: 'Create Work Pack',
              elementId: 'UserTask_CreateWorkPack',
              processInstanceKey: '77',
              creationDate: '2026-10-21T06:00:00Z',
            },
          ];
          if (completed && afterComplete === 'returned') {
            return json(200, [{ ...open[0], key: '999' }]);
          }
          return json(200, completed ? [] : open);
        }
        case '/api/v1/tasks/999':
          return json(200, {
            ...{
              key: '999',
              name: 'Create Work Pack',
              elementId: 'UserTask_CreateWorkPack',
              processInstanceKey: '77',
              creationDate: 'x',
            },
            variables: {},
            validationMessages: ['Activity A-2201 is not in project PRJ-139'],
          });
        case `/api/v1/tasks/${TASK}/complete`:
        case '/api/v1/tasks/999/complete':
          completed = true;
          return new Response(null, { status: 204 });
        default:
          return json(404, {});
      }
    }),
  );
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('option', { name: /DWG-118/ });
  const field = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
  await user.selectOptions(field('Project'), 'PRJ-139');
  await user.selectOptions(field('Discipline'), 'Structural');
  await user.selectOptions(field('Activity'), 'A-2201');
  await user.selectOptions(field('Drawing'), 'DWG-118');
  await user.type(screen.getByLabelText('Date to complete'), '2026-11-30');
  await user.selectOptions(field('Phase 1'), 'Cutting');
  await user.type(screen.getByLabelText('Man hours 1'), '120');
  await user.click(screen.getByRole('button', { name: 'Add phase' }));
  await user.selectOptions(field('Phase 2'), 'Engineering');
  await user.type(screen.getByLabelText('Man hours 2'), '40.5');
  await user.selectOptions(field('Material 1'), 'MAT-PIPE-06');
  await user.selectOptions(field('Phase for material 1'), 'Cutting');
}

function open() {
  stub();
  const user = userEvent.setup();
  render(<NewWorkPack api={apiClient()} />);
  return user;
}

describe('BPA-148 the Create Work Pack screen', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-123';
    afterComplete = 'saved';
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA148_theActivityWaitsForTheProjectAndTheDiscipline', async () => {
    const user = open();
    await screen.findByRole('option', { name: /DWG-118/ });

    expect(screen.getByRole('combobox', { name: /^Activity/ })).toBeDisabled();
    // changed on purpose (Ahsan, 16 Dec 2026): Discipline lists every discipline with no project chosen; the Activity opens once a project or a discipline is chosen
    expect(screen.getByText('Choose a project or discipline first')).toBeInTheDocument();
    expect(
      within(screen.getByLabelText('Discipline'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['', 'Piping', 'Structural']);
    await user.selectOptions(screen.getByLabelText('Project'), 'PRJ-139');
    expect(
      within(screen.getByLabelText('Discipline'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['', 'Structural']); // only this project's disciplines
    expect(screen.getByRole('combobox', { name: /^Activity/ })).toBeEnabled();
    await user.selectOptions(screen.getByLabelText('Discipline'), 'Structural');
    expect(
      within(screen.getByRole('combobox', { name: /^Activity/ })).getByRole('option', { name: /A-2201/ }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('combobox', { name: /^Activity/ })).queryByRole('option', { name: /A-2301/ }),
    ).not.toBeInTheDocument();
  });

  it('BPA148_aDisciplineAloneNarrowsTheActivitiesAndAnActivityChoosesItsProject', async () => {
    const user = open();
    await screen.findByRole('option', { name: /DWG-118/ });

    await user.selectOptions(screen.getByLabelText('Discipline'), 'Piping');
    const activity = screen.getByRole('combobox', { name: /^Activity/ });
    expect(
      within(activity)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['', 'A-2301 Other project']);
    await user.selectOptions(activity, 'A-2301');

    expect(screen.getByLabelText('Project')).toHaveValue('PRJ-140'); // no project was chosen: the activity's project is taken
    expect(await screen.findByText('Job Code')).toBeInTheDocument();
    expect(screen.getByText('JC-140')).toBeInTheDocument();
  });

  it('BPA148_thereIsNoWorkPackIdFieldAndOnlyFabricationAndErectionAreOffered', async () => {
    open();
    await screen.findByRole('option', { name: /DWG-118/ });

    expect(screen.queryByLabelText('Work Pack ID')).not.toBeInTheDocument(); // the number is system generated and shown once the Draft exists
    expect(
      within(screen.getByLabelText('Department'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Fabrication', 'Erection']); // changed on purpose: exactly these two, no blank and no Assembly
  });

  it('BPA148_onlyAProjectWithActivitiesIsOffered', async () => {
    open();
    await screen.findByRole('option', { name: /DWG-118/ });

    expect(
      within(screen.getByLabelText('Project'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['', 'PRJ-139', 'PRJ-140']); // PRJ-141 has no activity
  });

  it('BPA148_addPhaseAddsALineAndAPhaseIsOfferedOnce', async () => {
    const user = open();
    await screen.findByRole('option', { name: /DWG-118/ });
    await user.selectOptions(screen.getByLabelText('Phase 1'), 'Cutting');

    await user.click(screen.getByRole('button', { name: 'Add phase' }));

    expect(
      within(screen.getByLabelText('Phase 2'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['', 'Welding', 'Finishing', 'E&I']);
    await user.click(screen.getByRole('button', { name: 'Remove phase 2' }));
    expect(screen.queryByLabelText('Phase 2')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove phase 1' })); // changed on purpose: every line has Remove, the first too
    expect(screen.queryByLabelText('Phase 1')).not.toBeInTheDocument();
  });

  it('BPA148_aPhaseThatIsChosenIsOfferedOnlyOnceAcrossTheLines', async () => {
    const user = open();
    await screen.findByRole('option', { name: /DWG-118/ });
    await user.selectOptions(screen.getByLabelText('Phase 1'), 'Cutting');
    await user.click(screen.getByRole('button', { name: 'Add phase' }));
    await user.selectOptions(screen.getByLabelText('Phase 2'), 'Welding');

    expect(
      within(screen.getByLabelText('Phase 1'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['', 'Cutting', 'Finishing', 'E&I']); // Welding is taken by line 2
  });

  it('BPA148_addMaterialAddsALineWithRemove', async () => {
    const user = open();
    await screen.findByRole('option', { name: /DWG-118/ });

    await user.click(screen.getByRole('button', { name: 'Add material' }));
    expect(screen.getByLabelText('Material 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove material 2' }));
    expect(screen.queryByLabelText('Material 2')).not.toBeInTheDocument();
  });

  it('BPA148_theEstimateBlockComesBeforeTheMaterialsBlock', async () => {
    open();
    await screen.findByRole('option', { name: /DWG-118/ });

    const estimate = screen.getByRole('heading', { name: /Estimate by phase/ });
    const materials = screen.getByRole('heading', { name: /^Materials/ });
    expect(Boolean(estimate.compareDocumentPosition(materials) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it('BPA148_saveAsDraftStartsTheRequestAndCompletesTheCreateTask', async () => {
    const user = open();
    await fill(user);

    await user.click(screen.getByRole('button', { name: 'Save as Draft' }));

    await waitFor(() => expect(calls.some((c) => c.path === `/api/v1/tasks/${TASK}/complete`)).toBe(true));
    expect(calls.find((c) => c.path === '/api/v1/workpacks' && c.method === 'POST')?.body).toEqual({ projectRef: 'PRJ-139' });
    expect(calls.find((c) => c.path === `/api/v1/tasks/${TASK}/complete`)?.body).toEqual({
      variables: {
        activityRef: 'A-2201',
        drawingRef: 'DWG-118',
        departmentRef: 'Fabrication',
        completionDate: '2026-11-30',
        phases: [
          { phase: 'Cutting', manhours: 120 },
          { phase: 'Engineering', manhours: 40.5 }, // the prototype's E&I is the data model's Engineering
        ],
        materials: [{ materialRef: 'MAT-PIPE-06', phase: 'Cutting' }],
      },
    });
  });

  it('BPA148_nothingStartsWhileAFieldIsMissing', async () => {
    const user = open();
    await screen.findByRole('option', { name: /DWG-118/ });

    await user.click(screen.getByRole('button', { name: 'Save as Draft' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose one of your assigned projects');
    expect(calls.some((c) => c.path === '/api/v1/workpacks' && c.method === 'POST')).toBe(false);
  });

  it('BPA148_theSaveStepsMessagesShowAndASecondSaveCompletesTheSameTask', async () => {
    afterComplete = 'returned';
    const user = open();
    await fill(user);

    await user.click(screen.getByRole('button', { name: 'Save as Draft' }));

    expect(await screen.findByText('Activity A-2201 is not in project PRJ-139', {}, { timeout: 8000 })).toBeInTheDocument();
    afterComplete = 'saved';
    completed = false;
    await user.click(screen.getByRole('button', { name: 'Save as Draft' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/tasks/999/complete')).toBe(true));
    expect(calls.filter((c) => c.path === '/api/v1/workpacks' && c.method === 'POST')).toHaveLength(1); // no second request started
  }, 20000);

  it('BPA148_theChecksFollowTheFields', async () => {
    const user = open();
    await fill(user);

    const checks = within(screen.getByRole('complementary', { name: 'Checks' }));
    for (const label of ['Assigned project', 'Activity and drawing', 'Materials', 'Man hours', 'Date to complete']) {
      expect(checks.getByText(label).closest('li')).toHaveAttribute('data-state', 'pass');
    }
    expect(checks.getByText('Total 160.5 h')).toBeInTheDocument();
  });
});
