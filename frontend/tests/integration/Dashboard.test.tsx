import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-127: the role dashboard (docs/ui-prototype/03-Personas-all.html, the nine home sections; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-127.md). The Jira user names
// ("pe.user", "cc.user", "pc.user", "tk.user", "pm.user") are the prototype's; the portal's personas are the Camunda groups (docs/04), so "pe.user" is `project-engineer` here (C8).
// Figures with an endpoint (tasks, projects, Work Packs, notifications) come from the backend stub; the ones with none come from WireMock through the same-origin path /mock
// (decision of Ahsan, 30 Nov 2026); since BPA-144 (3 Dec 2026) no widget shows a "Demo data" chip. The WireMock answer is a stub here, shaped like the draft schemas of the plan.
const TITLES = [
  'Summary',
  'Needs attention',
  'Where is work waiting?',
  'Progress to date',
  'Projects & Work Packs',
  'Tasks pending',
  'Man-hours and progress',
  'Man-hours by phase',
  'Manpower',
];

/** U-D86: the sections of each persona (Jira BPA-127), as section numbers. BPA-148 (Ahsan, 10 Dec 2026): sections 6 (Tasks pending, now the Tasks pending page) and 7 to 9 (the man-hours and manpower widgets) are not on the Dashboard; they are the Man-hours and Manpower pages. */
const SECTIONS: Record<string, number[]> = {
  'time-method-analyst': [1, 2, 3, 4, 5],
  'project-engineer': [1, 2, 3, 4, 5],
  'production-planner': [1, 2, 3, 4, 5],
  'ppc-team': [1, 2, 3, 4, 5],
  'project-manager': [1, 2, 3, 4, 5],
  'production-team': [1, 2, 3, 4, 5],
  'workpack-owner': [1, 2, 3, 4, 5],
  supervisor: [1, 2, 3],
  timekeeper: [1, 2, 3],
  'production-supervisor': [1, 2, 3, 4],
  'cost-controller': [1, 2, 4],
};

const DEPARTMENT: Record<string, string> = {
  'time-method-analyst': 'ppc',
  'production-planner': 'ppc',
  'ppc-team': 'ppc',
  'project-engineer': 'engineering',
  'project-manager': 'pm',
  'cost-controller': 'pcon',
};
const departmentOf = (group: string) => DEPARTMENT[group] ?? 'production';

const TASKS_PENDING: Record<string, { type: string; value: number; unit: string }[]> = {
  ppc: [
    { type: 'Draft Work Packs', value: 2, unit: 'count' },
    { type: 'Released, not scheduled', value: 1, unit: 'count' },
    { type: 'Hours with PPC Team', value: 3, unit: 'count' },
  ],
  production: [
    { type: 'Work Packs in progress', value: 5, unit: 'count' },
    { type: 'Waiting for Workers', value: 1, unit: 'count' },
    { type: 'Hours with Timekeeper', value: 6, unit: 'count' },
    { type: 'Hours with Production Supervisor', value: 2, unit: 'count' },
  ],
  engineering: [{ type: 'Waiting for release sign-off', value: 2, unit: 'count' }],
  pm: [{ type: 'Weeks waiting for approval', value: 2, unit: 'count' }],
  pcon: [{ type: 'CBS over forecast > 15 %', value: 1, unit: 'count' }],
};

const ROW = (workpackNumber: string, projectRef: string, status: string, pct: number | null) => ({
  workpackNumber,
  activityRef: 'A-2201',
  drawingRef: 'DWG-118',
  departmentRef: 'Fabrication',
  projectRef,
  status,
  assignmentState: null,
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  approvedPct: pct,
  approvedWeekEnding: null,
  earnedManhours: null,
});
const ROWS = [
  ROW('WP-000001', 'PRJ-139', 'Draft', null),
  ROW('WP-000002', 'PRJ-139', 'In Progress', 40),
  ROW('WP-000003', 'PRJ-139', 'Completed', 100),
  ROW('WP-000004', 'PRJ-140', 'In Progress', 60),
];

const TASK = {
  key: '2251799813692500',
  name: 'Book hours',
  elementId: 'UserTask_BookHours',
  processInstanceKey: '2251799813692400',
  workpackNumber: 'WP-000002',
  creationDate: '2026-11-17T06:00:00Z',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Options = { workStatus?: number; rows?: typeof ROWS };

function fakeBackend(group: string, { workStatus = 200, rows = ROWS }: Options = {}) {
  const mockCalls: { path: string; query: URLSearchParams; persona: string | null }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const path = url.pathname;
      if (path === '/api/v1/me') {
        return json(200, { username: group, groups: [group] });
      }
      if (path === '/api/v1/business-date') {
        return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      }
      if (path === '/api/v1/me/projects') {
        return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      }
      if (path === '/api/v1/tasks') {
        return json(200, [TASK]);
      }
      if (path === '/api/v1/me/notifications') {
        return json(200, []);
      }
      if (path === '/api/v1/workpacks') {
        const status = url.searchParams.get('status');
        return json(
          200,
          rows.filter((r) => !status || r.status === status),
        );
      }
      if (
        path.startsWith('/mock/api/v1/me/dashboard/') ||
        /^\/api\/v1\/me\/dashboard\/(work|man-hours|work-pack-hours)$/.test(path)
      ) {
        mockCalls.push({ path, query: url.searchParams, persona: input.headers.get('X-Persona') });
        const inRange = url.searchParams.get('from') === '2026-11-13' && url.searchParams.get('to') === '2026-11-19';
        if (path.endsWith('/work')) {
          if (workStatus !== 200) {
            return json(workStatus, { detail: 'boom' });
          }
          const rows = TASKS_PENDING[departmentOf(group)].map((r) =>
            r.type === 'Hours with Timekeeper' && inRange ? { ...r, value: 4 } : r,
          );
          return json(200, {
            from: url.searchParams.get('from') ?? '2026-11-13',
            to: url.searchParams.get('to') ?? '2026-11-19',
            statuses: [
              {
                status: 'Draft',
                count: 3,
                roles: [
                  { group: 'time-method-analyst', task: 'Confirm Work Pack', count: 2, unit: 'Work Packs' },
                  { group: 'project-engineer', task: 'Sign off Work Pack release', count: 0, unit: 'Work Packs' },
                ],
              },
              {
                status: 'Released',
                count: 2,
                roles: [
                  { group: 'production-planner', task: 'Schedule Work Pack', count: 1, unit: 'Work Packs' },
                  { group: 'production-team', task: 'Submit Worker assignment', count: 1, unit: 'Work Packs' },
                ],
              },
              {
                status: 'In Progress',
                count: 5,
                roles: [
                  { group: 'supervisor', task: 'Book daily hours', count: 5, unit: 'Work Packs' },
                  {
                    group: 'timekeeper',
                    task: 'Validate hours',
                    count: inRange ? 4 : 6,
                    unit: 'Time sheets',
                    oldestWaitHours: 55,
                  },
                  { group: 'production-supervisor', task: 'Approve hours', count: 2, unit: 'Time sheets' },
                  { group: 'ppc-team', task: 'Final approval of hours', count: 3, unit: 'Time sheets' },
                  { group: 'project-manager', task: 'Approve the week’s progress', count: 1, unit: 'Weeks' },
                ],
              },
            ],
            progress: { gainedLastWeekPoints: 12, lastWeekEnding: '2026-11-12', earnedHours: 1200, estimatedHours: 3000 },
            tasksPending: rows,
          });
        }
        if (path.endsWith('/man-hours')) {
          return json(200, {
            from: '2026-11-13',
            to: '2026-11-19',
            workpacks: 4,
            estimatedHours: 3000,
            earnedHours: 1200,
            actualHours: 1300,
            phases: [
              { phase: 'Cutting', estimatedHours: 800, earnedHours: 400, actualHours: 420 },
              { phase: 'Welding', estimatedHours: 1200, earnedHours: 500, actualHours: 560 },
            ],
          });
        }
        if (path.endsWith('/work-pack-hours')) {
          return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] }); // BPA-148: the Man-hours page also reads its Work Pack table
        }
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workers: 18,
          directHire: 12,
          rental: 6,
          onLeave: 2,
          positions: [
            { position: 'Welder', directHire: 6, rental: 3 },
            { position: 'Fitter', directHire: 4, rental: 2 },
          ],
        });
      }
      return json(200, []);
    }),
  );
  return { mockCalls };
}

function open(group: string, options: Options = {}, route = '/') {
  const backend = fakeBackend(group, options);
  window.history.pushState({}, '', route);
  render(<App />);
  return backend;
}

const headings = () =>
  screen
    .queryAllByRole('heading', { level: 2 }) // BPA-146: none at all when the Dashboard holds no section (it has no task list any more)
    .map((h) => h.textContent ?? '')
    .filter((t) => TITLES.includes(t));
const section = (title: string) => screen.getByRole('region', { name: title });

describe('BPA-127 role dashboard', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  // Scenario Outline: sections shown per role (pe.user, cc.user, pc.user).
  it.each([
    ['project-engineer', 'pe.user'],
    ['cost-controller', 'cc.user'],
    ['ppc-team', 'pc.user'],
  ])('BPA127_sectionsShownPerRole %s (%s)', async (group) => {
    open(group);

    await screen.findByRole('region', { name: 'Summary' });
    await waitFor(() => expect(headings()).toEqual(SECTIONS[group].map((n) => TITLES[n - 1])));
  });

  it.each(Object.keys(SECTIONS))('BPA127_sectionsPerPersona %s', async (group) => {
    open(group);

    await screen.findByRole('region', { name: 'Summary' });
    await waitFor(() => expect(headings()).toEqual(SECTIONS[group].map((n) => TITLES[n - 1])));
  });

  it('BPA127_countsFollowTheDateFilter', async () => {
    const { mockCalls } = open('timekeeper');
    const user = userEvent.setup();
    await screen.findByRole('region', { name: 'Where is work waiting?' });

    // the default range is the open week of the business date (Friday 13 to Thursday 19 Nov; ASSUMPTION)
    await waitFor(() =>
      expect(mockCalls.some((c) => c.query.get('from') === '2026-11-13' && c.query.get('to') === '2026-11-19')).toBe(true),
    );

    await user.click(screen.getByRole('button', { name: /Dates/ }));
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-13' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-19' } });

    // BPA-148: the Tasks pending section is its own page; the range changing its counts is checked in BPA127_aNewRangeChangesTheRequestAndTheFigure
    const waiting = section('Where is work waiting?');
    expect(await within(waiting).findByRole('button', { name: /Timekeeper.*Validate hours.*4/ })).toBeInTheDocument();
    // BPA-140: the three real reads carry the session, not an X-Persona header (the persona is the logged-in user)
    const real = mockCalls.filter((c) => !c.path.startsWith('/mock/'));
    expect(real.length).toBeGreaterThan(0);
    expect(real.every((c) => c.persona === null)).toBe(true);
  });

  it('BPA127_noProjectSelected', async () => {
    open('project-engineer');
    const user = userEvent.setup();
    await screen.findByRole('region', { name: 'Summary' });

    await user.click(screen.getByRole('button', { name: /Projects:/ }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(await screen.findByText('No project selected')).toBeInTheDocument();
    expect(headings()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Select all projects' }));
    expect(await screen.findByRole('region', { name: 'Summary' })).toBeInTheDocument();
  });

  // Extras (plan section 6).
  it('BPA127_demoDataLabel', async () => {
    open('ppc-team');
    await screen.findByRole('region', { name: 'Where is work waiting?' });

    // BPA-140, BPA-141 (changed): the work, man-hours, Work Pack hours and Manpower reads are real, so their sections have no chip
    for (const title of ['Summary', 'Needs attention', 'Projects & Work Packs', 'Where is work waiting?']) {
      // BPA-148: Tasks pending is its own page
      expect(within(section(title)).queryByText('Demo data')).not.toBeInTheDocument();
    }
    const progress = section('Progress to date');
    expect(
      within(within(progress).getByRole('group', { name: 'Gained last week' })).queryByText('Demo data'),
    ).not.toBeInTheDocument();
    expect(
      within(within(progress).getByRole('group', { name: 'Completed Work Packs' })).queryByText('Demo data'),
    ).not.toBeInTheDocument();
  });

  it('BPA127_sectionFailureIsIsolated', async () => {
    open('ppc-team', { workStatus: 500 });

    const waiting = await screen.findByRole('region', { name: 'Where is work waiting?' });
    expect(await within(waiting).findByText('We couldn’t load your data.')).toBeInTheDocument();
    expect(within(section('Summary')).getByText('My open tasks')).toBeInTheDocument();
  });

  it('BPA127_summaryAndProgressTilesFromTheBackend', async () => {
    open('ppc-team');

    const summary = await screen.findByRole('region', { name: 'Summary' });
    expect(await within(summary).findByRole('button', { name: /My open tasks/ })).toHaveTextContent('1');
    expect(within(summary).getByRole('button', { name: /My projects/ })).toHaveTextContent('2');
    const progress = section('Progress to date');
    expect(
      await within(within(progress).getByRole('group', { name: 'Completed Work Packs' })).findByText('1 of 4'),
    ).toBeInTheDocument();
    expect(within(within(progress).getByRole('group', { name: 'Average completion' })).getByText('50%')).toBeInTheDocument();
  });

  it('BPA127_projectsAndWorkPacksBarsAndClickThrough', async () => {
    open('ppc-team');
    const user = userEvent.setup();
    const projects = await screen.findByRole('region', { name: 'Projects & Work Packs' });

    await user.click(await within(projects).findByRole('button', { name: 'Open Work Packs for PRJ-139' }));

    await waitFor(() => expect(window.location.pathname).toBe('/workpacks'));
    expect(await screen.findByRole('button', { name: 'Remove filter Project: PRJ-139' })).toBeInTheDocument(); // BPA-146: the Projects picker replaced the Project select; the chip shows the project
  });

  it('BPA127_anotherRolesCardOpensTheWorkPacksOfThatStatus', async () => {
    open('project-manager');
    const user = userEvent.setup();
    const waiting = await screen.findByRole('region', { name: 'Where is work waiting?' });

    await user.click(await within(waiting).findByRole('tab', { name: /Draft/ }));
    await user.click(within(waiting).getByRole('button', { name: /Time & Method Analyst.*Confirm Work Pack/ }));

    await waitFor(() => expect(window.location.pathname).toBe('/workpacks'));
    expect(await screen.findByRole('button', { name: 'Remove filter Work Pack status: Draft' })).toBeInTheDocument(); // BPA-146: the Filter pill replaced the Status select
  });

  it('BPA127_ownCardIsMarkedYouAndSelectedByDefault', async () => {
    open('timekeeper');

    const waiting = await screen.findByRole('region', { name: 'Where is work waiting?' });
    expect(await within(waiting).findByRole('tab', { name: /In Progress/, selected: true })).toBeInTheDocument();
    const own = within(waiting).getByRole('button', { name: /Timekeeper.*Validate hours/ });
    expect(within(own).getByText('You')).toBeInTheDocument();
    expect(within(own).getByText('Oldest waiting 55 h')).toBeInTheDocument();
  });

  it('BPA127_tilesAndTaskCardsOpenTheScreens', async () => {
    open('supervisor');
    const user = userEvent.setup();
    const summary = await screen.findByRole('region', { name: 'Summary' });

    await user.click(await within(summary).findByRole('button', { name: /My projects/ }));
    await waitFor(() => expect(window.location.pathname).toBe('/projects'));
  });

  it('BPA127_aTaskCardOpensMyTasks', async () => {
    open('supervisor');
    const user = userEvent.setup();
    const attention = await screen.findByRole('region', { name: 'Needs attention' });

    await user.click(await within(attention).findByRole('button', { name: /Book hours WP-000002/ }));

    await waitFor(() => expect(window.location.pathname).toBe('/tasks'));
  });

  it('BPA127_theNotificationsTileHasNoScreen', async () => {
    open('ppc-team');

    const summary = await screen.findByRole('region', { name: 'Summary' });
    expect(await within(summary).findByRole('group', { name: 'Notifications' })).toBeInTheDocument();
    expect(within(summary).queryByRole('button', { name: /Notifications/ })).not.toBeInTheDocument();
  });

  it('BPA127_planP6HasNoPlanData', async () => {
    open('ppc-team', {}, '/man-hours'); // BPA-148: the man-hours widgets are on their page

    const mh = await screen.findByRole('region', { name: 'Man-hours and progress' });
    expect(within(await within(mh).findByRole('group', { name: 'Plan (P6)' })).getByText('No plan data')).toBeInTheDocument();
  });

  // Review fixes (qa-reviewer, 30 Nov): the date filter is really changed, no read goes out for an impossible range, and a Work Pack with no locked week is not a 0 % in the average.
  it('BPA127_aNewRangeChangesTheRequestAndTheFigure', async () => {
    const { mockCalls } = open('timekeeper', {}, '/tasks-pending'); // BPA-148: Tasks pending is its own page
    const user = userEvent.setup();
    const tasks = await screen.findByRole('region', { name: 'Tasks pending' });
    expect(await within(tasks).findByRole('button', { name: /Hours with Timekeeper\s*4/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Dates/ }));
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-06' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-12' } });

    expect(await within(tasks).findByRole('button', { name: /Hours with Timekeeper\s*6/ })).toBeInTheDocument();
    expect(mockCalls.some((c) => c.query.get('from') === '2026-11-06' && c.query.get('to') === '2026-11-12')).toBe(true);
  });

  it('BPA127_noReadIsSentWhenFromIsAfterTo', async () => {
    const { mockCalls } = open('timekeeper', {}, '/tasks-pending'); // BPA-148: Tasks pending is its own page
    const user = userEvent.setup();
    await screen.findByRole('region', { name: 'Tasks pending' });

    await user.click(screen.getByRole('button', { name: /Dates/ }));
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-25' } });

    expect(await screen.findByText('From date must not be after To date')).toBeInTheDocument();
    expect(mockCalls.some((c) => c.query.get('from') === '2026-11-25')).toBe(false);
  });

  it('BPA127_averageCompletionIgnoresAWorkPackWithNoLockedWeek', async () => {
    open('ppc-team', {
      rows: [ROW('WP-000002', 'PRJ-139', 'In Progress', 40), ROW('WP-000005', 'PRJ-139', 'In Progress', null)],
    });

    const progress = await screen.findByRole('region', { name: 'Progress to date' });
    expect(
      await within(await within(progress).findByRole('group', { name: 'Average completion' })).findByText('40%'),
    ).toBeInTheDocument();
  });
});
