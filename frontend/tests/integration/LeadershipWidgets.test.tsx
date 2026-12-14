import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-118 checkpoint 3 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-118.md; docs/ui-prototype/02-Leadership-dashboard.html): the Leadership dashboard shows the nine sections of the
// prototype in its order, from the real reads, with the figures worked out in React. Today is 19 Nov 2026; the default range is the open week 13 to 19 Nov (one week). Every rule is an ASSUMPTION.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const WORK = {
  from: '2026-11-13',
  to: '2026-11-19',
  statuses: [
    {
      status: 'Draft',
      count: 3,
      roles: [{ group: 'time-method-analyst', task: 'Confirm Work Pack', count: 3, unit: 'Work Packs', oldestWaitHours: 12 }],
    },
    {
      status: 'Released',
      count: 2,
      roles: [{ group: 'production-planner', task: 'Schedule Work Pack', count: 2, unit: 'Work Packs', oldestWaitHours: 60 }],
    },
    { status: 'In Progress', count: 4, roles: [] },
  ],
  progress: { earnedHours: 350, estimatedHours: 1000, lastWeekEnding: '2026-11-12', gainedLastWeekPoints: 2 },
  tasksPending: [],
  readiness: {
    drafts: 6,
    ready: 2,
    waitingMaterials: 1,
    waitingDrawing: 2,
    waitingRevision: 1,
    hoursHeld: { ready: 1200, waitingMaterials: 59800, waitingDrawing: 123000, waitingRevision: 0 },
  },
  signals: {
    retractionsWaiting: 2,
    fmsRowsNotRead: 3,
    reopenedWeeks: [
      { weekEnding: '2026-11-12', reopenedBy: 'project-manager', reopenedAt: '2026-11-18T08:00:00Z', reason: 'Late hours' },
    ],
    cbs: [{ cbsCode: 'CBS-1', budgetHours: 500, actualHours: 260, earnedHours: 200 }],
  },
  openTasks: [
    { projectRef: 'PRJ-139', group: 'timekeeper', count: 4 },
    { projectRef: 'PRJ-140', group: 'production-planner', count: 2 },
  ],
  taskRows: [
    {
      projectRef: 'PRJ-139',
      group: 'time-method-analyst',
      task: 'Confirm Work Pack',
      workpackNumber: 'WP-000010',
      waitHours: 20,
    },
    {
      projectRef: 'PRJ-139',
      group: 'time-method-analyst',
      task: 'Confirm Work Pack',
      workpackNumber: 'WP-000011',
      waitHours: 52.4,
    },
    { projectRef: 'PRJ-140', group: 'time-method-analyst', task: 'Confirm Work Pack', workpackNumber: 'WP-000012' },
    { projectRef: 'PRJ-139', group: 'timekeeper', task: 'Validate hours', workpackNumber: 'WP-000001', waitHours: 60 },
    { projectRef: 'PRJ-140', group: 'production-planner', task: 'Schedule Work Pack', workpackNumber: 'WP-000020', waitHours: 8 },
  ],
};
const TIME_SHEETS = {
  from: '2026-11-13',
  to: '2026-11-19',
  yardSupervisors: [],
  rows: [
    {
      id: 'a',
      workpackNumber: 'WP-000001',
      workDate: '2026-11-14',
      hours: 8,
      phase: 'Cutting',
      status: 'With Timekeeper',
      waitingHours: 60,
    },
    {
      id: 'b',
      workpackNumber: 'WP-000001',
      workDate: '2026-11-15',
      hours: 8,
      phase: 'Cutting',
      status: 'Returned',
      returnedTimes: 2,
    },
    { id: 'c', workpackNumber: 'WP-000002', workDate: '2026-11-16', hours: 8, phase: 'Welding', status: 'Approved' },
  ],
};
const WORKERS = {
  from: '2026-11-13',
  to: '2026-11-19',
  rows: [
    {
      badgeNo: 'E1',
      name: 'Worker E1',
      position: 'Welder',
      employeeType: 'Direct Hire',
      workpackCount: 1,
      hours: 8,
      onLeave: false,
      department: 'Fabrication',
      yardSupervisor: 'Synthetic Yard Supervisor A',
      projectRef: 'PRJ-139',
      workpackPhase: 'WP-000001 · Welding',
    },
    {
      badgeNo: 'E2',
      name: 'Worker E2',
      position: 'Fitter',
      employeeType: 'Rental',
      workpackCount: 1,
      hours: 8,
      onLeave: false,
      department: 'Fabrication',
    },
    {
      badgeNo: 'E3',
      name: 'Worker E3',
      position: 'Fitter',
      employeeType: 'Direct Hire',
      workpackCount: 1,
      hours: 8,
      onLeave: false,
      department: 'Assembly',
      yardSupervisor: 'Synthetic Yard Supervisor A',
    },
  ],
};
const MAN_HOURS = {
  from: '2026-11-13',
  to: '2026-11-19',
  workpacks: 2,
  estimatedHours: 1000,
  planHours: 400,
  earnedHours: 350,
  actualHours: 380,
  phases: [
    {
      phase: 'Cutting',
      estimatedHours: 600,
      actualHours: 200,
      earnedHours: 264,
      planHours: 300,
      workpacks: { draft: 1, released: 2, inProgress: 3, completed: 4 },
      items: [
        { workpackNumber: 'WP-000001', projectRef: 'PRJ-139', status: 'Draft', estimatedHours: 1200 },
        { workpackNumber: 'WP-000002', projectRef: 'PRJ-140', status: 'Released', estimatedHours: 300 },
      ],
    },
    {
      phase: 'Welding',
      estimatedHours: 400,
      actualHours: 180,
      earnedHours: 86,
      planHours: 100,
      workpacks: { draft: 0, released: 0, inProgress: 1, completed: 0 },
    },
  ],
  weekly: [
    { weekEnding: '2026-11-05', locked: true, earnedHours: 120, actualHours: 100 },
    { weekEnding: '2026-11-12', locked: true, earnedHours: 230, actualHours: 250 },
    { weekEnding: '2026-11-19', locked: false, actualHours: 30 },
  ],
};
const MANPOWER = {
  from: '2026-11-13',
  to: '2026-11-19',
  workers: 10,
  directHire: 6,
  rental: 4,
  onLeave: 1,
  positions: [
    { position: 'Welder', directHire: 4, rental: 1 },
    { position: 'Fitter', directHire: 2, rental: 3 },
  ],
  crews: [
    {
      yardSupervisor: 'Synthetic Yard Supervisor A',
      projectRef: 'PRJ-139',
      crew: 5,
      directHire: 3,
      rental: 2,
      withHours: 4,
      approvedHours: 1741,
      onLeaveNextWeek: 1,
    },
    {
      yardSupervisor: 'Synthetic Yard Supervisor B',
      projectRef: 'PRJ-140',
      crew: 2,
      directHire: 2,
      rental: 0,
      withHours: 1,
      approvedHours: 0,
      onLeaveNextWeek: 0,
    },
  ],
  nextWeek: {
    from: '2026-11-20',
    to: '2026-11-26',
    positions: [
      { position: 'Welder', available: 1, onLeave: 0 },
      { position: 'Fitter', available: 3, onLeave: 1 },
    ],
  },
};
const WORK_PACK_HOURS = {
  from: '2026-11-13',
  to: '2026-11-19',
  rows: [
    {
      workpackNumber: 'WP-000001',
      projectRef: 'PRJ-139',
      phases: ['Cutting', 'Welding'],
      estimatedHours: 700,
      earnedHours: 250,
      actualHours: 300,
      status: 'In Progress',
      plannedStart: '2026-11-10',
      plannedEnd: '2026-11-30',
    },
    {
      workpackNumber: 'WP-000002',
      projectRef: 'PRJ-140',
      phases: ['Welding'],
      estimatedHours: 300,
      earnedHours: 100,
      actualHours: 80,
    },
  ],
};
const PROJECTS = {
  rows: [
    {
      projectRef: 'PRJ-139',
      name: 'Synthetic Package A',
      stage: 'In Progress',
      health: 'On track',
      facilityType: 'Module',
      crpoNo: 'C-1',
      live: true,
      estimatedHours: 1000,
      earnedPct: 35,
      deltaHours: -60,
      workpackStatus: { draft: 1, released: 1, inProgress: 2, completed: 0 },
    },
    {
      projectRef: 'PRJ-140',
      name: 'Synthetic Package B',
      stage: 'Planned',
      health: 'Not started',
      facilityType: 'Skid',
      crpoNo: 'C-2',
      live: false,
      workpackStatus: { draft: 4, released: 0, inProgress: 0, completed: 0 },
    },
    {
      projectRef: 'PRJ-142',
      name: 'Synthetic Package C',
      stage: 'In Progress',
      health: 'On track',
      live: true,
      workpackStatus: { draft: 0, released: 0, inProgress: 0, completed: 0 },
    },
  ],
};

const SECTIONS = ['Summary', 'Needs attention', 'Where is work waiting?', 'Progress to date', 'Projects & Work Packs']; // BPA-148: Tasks pending, Man-hours and progress, Man-hours by phase and Manpower are on their own pages (/tasks-pending, /man-hours, /manpower), not on the Dashboard

let paths: string[] = [];
let personaHeaders: (string | null)[] = [];

function open(group = 'leadership', stubs: Record<string, (url: URL) => Response> = {}, route = '/') {
  paths = [];
  personaHeaders = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      paths.push(p);
      personaHeaders.push(input.headers.get('X-Persona'));
      if (stubs[p]) return stubs[p](new URL(input.url));
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects')
        return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }, { projectRef: 'PRJ-142' }]);
      if (p === '/api/v1/me/dashboard/work') return json(200, WORK);
      if (p === '/api/v1/me/dashboard/man-hours') return json(200, MAN_HOURS);
      if (p === '/api/v1/me/dashboard/manpower') return json(200, MANPOWER);
      if (p === '/api/v1/me/dashboard/work-pack-hours') return json(200, WORK_PACK_HOURS);
      if (p === '/api/v1/me/dashboard/projects') return json(200, PROJECTS);
      if (p === '/api/v1/me/dashboard/time-sheets') return json(200, TIME_SHEETS);
      if (p === '/api/v1/me/dashboard/workers') return json(200, WORKERS);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', route);
  render(<App />);
}

const rowOf = (section: HTMLElement, label: string) =>
  within(section)
    .getAllByText(label)
    .map((e) => e.closest('.donut-row'))
    .find(Boolean) as HTMLElement;
const region = (name: string) => screen.findByRole('region', { name });
const follows = (a: HTMLElement, b: HTMLElement) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('BPA-118 Leadership dashboard widgets', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA118_theLeadershipDashboardShowsTheFiveSectionsInThePrototypeOrder', async () => {
    open();
    await region('Summary');
    for (const gone of ['Tasks pending', 'Man-hours and progress', 'Man-hours by phase', 'Manpower']) {
      expect(screen.queryByRole('region', { name: gone })).not.toBeInTheDocument(); // BPA-148: they are the Man-hours and Manpower pages
    }

    let previous: HTMLElement | null = null;
    for (const title of SECTIONS) {
      const section = await region(title);
      if (previous) {
        expect(follows(previous, section)).toBe(true);
      }
      previous = section;
    }
  });

  it('BPA118_theSummaryIsTheRuleBasedSentence', async () => {
    open();

    const summary = await region('Summary');

    expect(
      await within(summary).findByText(
        'Up to Week 46: earned man-hours are 5 points behind the P6 plan, furthest behind Synthetic Package A; actual hours are 9% above earned. In the selected dates, 1 time sheets were returned. Right now, 1 hour packages have waited over 48 h, longest with the Timekeeper.',
      ),
    ).toBeInTheDocument();
  });

  it('BPA118_progressShowsTheVerdictAndTheUtilization', async () => {
    open();

    const progress = await region('Progress to date');

    expect(await within(progress).findByText('5 points behind plan · 50 h to recover')).toBeInTheDocument();
    expect(within(progress).getByRole('img', { name: 'Utilization 63%' })).toBeInTheDocument(); // 380 h / (10 workers x 60 h x 1 week)
    expect(within(progress).getByText('workers with approved hours', { exact: false })).toHaveTextContent(
      '10 workers with approved hours',
    ); // BPA-148 (changed on purpose): the line reads as the prototype's
  });

  it('BPA118_theProjectsDonutRegroupsByStageHealthAndFacilityTypeAndHasNoYardOption', async () => {
    open();
    const user = userEvent.setup();
    const section = await region('Projects & Work Packs');

    await within(section).findAllByText('In Progress');
    expect(rowOf(section, 'In Progress')).toHaveTextContent('2');
    await user.selectOptions(within(section).getByLabelText('View by'), 'Facility Type');
    expect(rowOf(section, 'Module')).toHaveTextContent('1');
    expect(rowOf(section, 'Not set')).toHaveTextContent('1'); // PRJ-142 has no facility type
    expect(within(section).queryByRole('option', { name: 'Yard' })).not.toBeInTheDocument(); // no source links a project to a yard
  });

  it('BPA148_theWorkPacksDonutIsByStatusAndTheReadinessRowsShowTheHoursHeld', async () => {
    open();
    const user = userEvent.setup();
    const section = await region('Projects & Work Packs');

    expect(await within(section).findByText('59.8k h held')).toBeInTheDocument();
    expect(within(section).getByText('123k h held')).toBeInTheDocument();
    expect(within(section).getByRole('img', { name: 'Number of Work Packs by status' })).toBeInTheDocument();
    await user.selectOptions(within(section).getByLabelText('Show'), 'Estimated man-hours');
    expect(within(section).getByRole('img', { name: 'Estimated man-hours by status' })).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Open Draft Work Packs: Ready to release' })).toBeInTheDocument();
    // BPA-148: the hour measures are to date, not the empty selected week: Actual is not 0
    await user.selectOptions(within(section).getByLabelText('Show'), 'Actual man-hours');
    expect(await within(section).findByText('300 h')).toBeInTheDocument();
  });

  it('BPA148_theOpenTasksRingShowsTheDepartmentsTheOverdueCountAndOpensTheTasksOfADepartment', async () => {
    open('leadership', {}, '/tasks-pending');
    const user = userEvent.setup();
    const section = await region('Tasks pending');

    expect(
      await within(section).findByRole('img', { name: 'Open tasks by department: PPC 4, Production 1' }),
    ).toBeInTheDocument();
    expect(within(section).getByText('open tasks')).toBeInTheDocument();
    expect(within(section).getAllByText('2 overdue').length).toBeGreaterThan(0); // the ring: 52.4 h and 60 h wait more than 48 h
    await user.click(within(section).getByRole('button', { name: /^PPC/ }));
    const drawer = screen.getByRole('dialog', { name: 'Open tasks · PPC' });
    expect(within(drawer).getByText('WP-000011')).toBeInTheDocument();
    expect(within(drawer).queryByText('WP-000001')).not.toBeInTheDocument(); // a Production task
    await user.keyboard('{Escape}');

    await user.selectOptions(within(section).getByLabelText('View open tasks by'), 'Waiting time');
    expect(within(section).getByRole('img', { name: /^Open tasks by waiting time: Under 24 h 2/ })).toBeInTheDocument();
  });

  it('BPA148_tasksPendingIsAHeatTableByDepartmentPersonaAndWaitingTime', async () => {
    open('leadership', {}, '/tasks-pending'); // BPA-148: Tasks pending is its own page

    const section = await region('Tasks pending');
    const table = await within(section).findByRole('table', { name: 'Open tasks by department, persona and waiting time' });

    expect(within(table).getByText('4 open')).toBeInTheDocument(); // PPC: three Confirm Work Pack and one Schedule Work Pack
    expect(within(table).getAllByText('1 overdue').length).toBe(2); // PPC (52.4 h) and Production (60 h)
    const row = within(table).getByRole('row', { name: /Time & Method Analyst/ });
    // Under 24 h 1 (20 h), 24-48 h none, 48-72 h 1 (52.4 h), Over 72 h none; the third task has no stored start: in the total only
    expect(
      within(row)
        .getAllByRole('button')
        .map((c) => c.textContent),
    ).toEqual(['1', '–', '1', '–']);
    expect(within(row).getByText('3')).toBeInTheDocument();
    for (const h of ['Under 24 h', '24–48 h', '48–72 h', 'Over 72 h', 'Total']) {
      expect(within(table).getByRole('columnheader', { name: h })).toBeInTheDocument();
    }
  });

  it('BPA148_theManHoursPageHasTheFiguresTheWeeklyBarsTheOverrunListAndThePhaseCards', async () => {
    open('leadership', {}, '/man-hours');
    const user = userEvent.setup();
    const section = await region('Man-hours and progress');

    expect(await within(section).findByText('Earned and actual each week')).toBeInTheDocument();
    expect(
      within(section).getByRole('img', { name: /W45 earned 120 actual 100, W46 earned 230 actual 250, W47 earned 0 actual 30/ }),
    ).toBeInTheDocument();
    expect(within(section).getByText(/Utilization/)).toBeInTheDocument();
    const overrun = within(section).getByLabelText('Group by');
    expect(overrun).toHaveValue('Project');
    await user.selectOptions(overrun, 'Facility Type');
    expect(within(section).getByText(/Facility Types · biggest overrun/)).toBeInTheDocument();

    const phases = await region('Man-hours by phase');
    const cutting = within(phases).getByRole('button', { name: 'Cutting man-hours' });
    expect(within(cutting).getByText('44%')).toBeInTheDocument(); // 264 of 600 h earned
    expect(within(cutting).getByText('Behind plan 6 pts')).toBeInTheDocument(); // plan 50%
    expect(within(cutting).getByText(/10 Work Packs · Draft 1 · Released 2 · In Progress 3 · Completed 4/)).toBeInTheDocument();
  });

  // Changed on purpose in the test above: the phase card is a button now (role group before), so it can open its drawer.
  it('BPA148_aPhaseCardOpensItsWorkPacksInADrawer', async () => {
    open('leadership', {}, '/man-hours');
    const user = userEvent.setup();
    const phases = await region('Man-hours by phase');

    await user.click(await within(phases).findByRole('button', { name: 'Cutting man-hours' }));
    const drawer = await screen.findByRole('dialog', { name: /Cutting · 10 Work Packs/ });

    expect(within(drawer).getByText('Work Pack phase')).toBeInTheDocument();
    expect(within(drawer).getByText('WP-000001')).toBeInTheDocument();
    expect(within(drawer).getByText('1,200 h')).toBeInTheDocument();
    expect(within(drawer).getByText('Draft')).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('BPA118_manpowerRegroupsByPositionAndEmployeeType', async () => {
    open('leadership', {}, '/manpower');
    const user = userEvent.setup();
    const section = await region('Manpower');

    await user.selectOptions(await within(section).findByLabelText('View by'), 'Position');
    expect(within(section).getAllByText('Welder').length).toBeGreaterThan(0);
    await user.selectOptions(within(section).getByLabelText('View by'), 'Employee Type');

    expect(within(section).getByRole('img', { name: '10 workers by Employee Type' })).toBeInTheDocument(); // the tiles also say Direct Hire and Rental
  });

  it('BPA118_theLeadershipDashboardReadsOnlyTheRealReads', async () => {
    open();
    await within(await region('Summary')).findByText(/Up to Week 46/);

    expect(paths.some((p) => p.startsWith('/mock'))).toBe(false);
    expect(personaHeaders.every((h) => h === null)).toBe(true);
    expect(paths).not.toContain('/api/v1/tasks');
    expect(paths).not.toContain('/api/v1/workpacks');
  });

  // QA review of PR1: the plan, the earned hours and the actual hours must be read at the same date, the last Locked week (the range ends in the open week, whose plan is not earned yet)
  it('BPA118_progressIsMeasuredAtTheLockedWeekNotAtTheEndOfTheRange', async () => {
    const toLocked = { ...MAN_HOURS, to: '2026-11-12', planHours: 340, earnedHours: 350, actualHours: 360 }; // on plan at the Locked week
    const toRangeEnd = { ...MAN_HOURS, planHours: 1000, earnedHours: 350, actualHours: 8 }; // the open week's plan would read as a large gap
    const reads: URLSearchParams[] = [];
    open('leadership', {
      '/api/v1/me/dashboard/man-hours': () => json(200, MAN_HOURS),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: Request) => {
        const url = new URL(input.url);
        if (url.pathname === '/api/v1/me/dashboard/man-hours') {
          reads.push(url.searchParams);
          return json(200, url.searchParams.get('to') === '2026-11-12' ? toLocked : toRangeEnd);
        }
        if (url.pathname === '/api/v1/me') return json(200, { username: 'leadership', groups: ['leadership'] });
        if (url.pathname === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
        if (url.pathname === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
        if (url.pathname === '/api/v1/me/dashboard/work') return json(200, WORK);
        if (url.pathname === '/api/v1/me/dashboard/manpower') return json(200, MANPOWER);
        if (url.pathname === '/api/v1/me/dashboard/work-pack-hours') return json(200, WORK_PACK_HOURS);
        if (url.pathname === '/api/v1/me/dashboard/projects') return json(200, PROJECTS);
        return json(200, []);
      }),
    );
    cleanup();
    render(<App />);

    const summary = await region('Summary');

    expect(
      await within(summary).findByText(
        'Synthetic Package A, up to Week 46: earned man-hours are on or ahead of plan; actual hours are 3% above earned. In the selected dates, no time sheets were returned. Right now, no hours have waited over 48 h.',
      ),
    ).toBeInTheDocument();
    expect(reads.some((q) => q.get('to') === '2026-11-12' && q.get('from') !== '2026-11-13')).toBe(true); // a read that ends at the Locked week and starts before the range
  });

  it('BPA118_aProjectWithNoLockedWeekSaysSoInTheSummary', async () => {
    open('leadership', { '/api/v1/me/dashboard/work': () => json(200, { ...WORK, progress: { estimatedHours: 1000 } }) });

    const summary = await region('Summary');

    expect(
      await within(summary).findByText(
        'No week is locked yet, so earned man-hours are not stated. In the selected dates, 1 time sheets were returned. Right now, 1 hour packages have waited over 48 h, longest with the Timekeeper.',
      ),
    ).toBeInTheDocument();
  });

  // ---- PR 2 (checkpoints 4 and 5): the widgets on the additive fields. Written after the code, so they were not shown failing first.
  it('BPA118_needsAttentionShowsTheNineRulesInThreeGroupsAndOpensADrawer', async () => {
    open();
    const user = userEvent.setup();
    const section = await region('Needs attention');

    const delivery = await within(section).findByRole('group', { name: 'Delivery' });
    expect(within(delivery).getByText(/Synthetic Package A furthest behind \(-60 h\)/)).toBeInTheDocument();
    expect(within(delivery).getByText(/CBS CBS-1 \+30%/)).toBeInTheDocument();
    expect(within(delivery).getByText(/Grinder 2 short/)).toBeInTheDocument();
    const approvals = within(section).getByRole('group', { name: 'Approvals waiting' });
    expect(within(approvals).getByText(/Longest at Timekeeper/)).toBeInTheDocument();
    expect(within(approvals).getByText(/Week 46/)).toBeInTheDocument();
    const data = within(section).getByRole('group', { name: 'Data and documents' });
    expect(within(data).getByText(/1 returned twice/)).toBeInTheDocument();
    expect(within(data).getByText(/3 rows not read/)).toBeInTheDocument();
    expect(within(data).queryByText(/Open revision notices/)).not.toBeInTheDocument(); // zero: no row, no drawer

    await user.click(within(delivery).getByRole('button', { name: /Projects behind plan/ }));
    const drawer = screen.getByRole('dialog', { name: 'Projects behind plan' });
    expect(within(drawer).getByText('Synthetic Package A')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Projects behind plan' })).not.toBeInTheDocument();
  });

  it('BPA118_readinessReadsNOfMDraftWorkPacks', async () => {
    open();
    const section = await region('Projects & Work Packs');

    expect(await within(section).findByRole('img', { name: '2 of 6 Draft Work Packs are ready to release' })).toBeInTheDocument();
    expect(within(section).getByText('Waiting for drawing (IFC)')).toBeInTheDocument();
    expect(within(section).getByText('Waiting for revision notice')).toBeInTheDocument();
  });

  it('BPA118_theStatusShareByProjectSortsAndNamesItsOrder', async () => {
    open();
    const user = userEvent.setup();
    const section = await region('Projects & Work Packs');

    expect(await within(section).findByText('8 Work Packs in 3 projects · sorted by most Work Packs')).toBeInTheDocument();
    expect(
      within(section).getByRole('img', { name: 'Synthetic Package A: Draft 25%, Released 25%, In Progress 50%, Completed 0%' }),
    ).toBeInTheDocument();
    await user.selectOptions(within(section).getByLabelText('Sort'), 'draft');
    expect(within(section).getByText('8 Work Packs in 3 projects · sorted by most Draft')).toBeInTheDocument();
  });

  it('BPA118_requiredVsAvailableNamesTheShortPositions', async () => {
    open('leadership', {}, '/manpower');
    const section = await region('Manpower');

    expect(await within(section).findByText('1 Position short')).toBeInTheDocument();
    expect(within(section).getByRole('img', { name: 'Grinder: required 2, available 0' })).toBeInTheDocument();
    expect(within(section).getByText('2 short')).toBeInTheDocument();
    expect(within(section).getAllByText('OK').length).toBeGreaterThan(0); // Pipe Fitter: nothing required, nobody
  });

  it('BPA118_manpowerRegroupsByYardSupervisorAndDepartment', async () => {
    open('leadership', {}, '/manpower');
    const user = userEvent.setup();
    const section = await region('Manpower');

    await user.selectOptions(await within(section).findByLabelText('View by'), 'Yard Supervisor');
    expect(within(section).getByText('Synthetic Yard Supervisor A')).toBeInTheDocument();
    expect(within(section).getByText('No supervisor')).toBeInTheDocument();
    await user.selectOptions(within(section).getByLabelText('View by'), 'Department');
    expect(within(section).getByText('Fabrication')).toBeInTheDocument();
    expect(within(section).getByText('Assembly')).toBeInTheDocument();
  });

  it('BPA118_tasksPendingAlsoShowsOpenTasksByPersonaAndProject', async () => {
    open('leadership', {}, '/tasks-pending'); // BPA-148: Tasks pending is its own page

    const section = await region('Tasks pending');
    const table = await within(section).findByRole('table', { name: 'Open tasks by persona and project' });

    const row = within(table).getByRole('row', { name: /Timekeeper/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Timekeeper Production', '4', '']);
    expect(within(table).getByRole('row', { name: /Production Planner/ })).toBeInTheDocument();
  });

  // ---- BPA-118 PR 3 review fix: a heat cell opens the tasks behind it (the prototype's "Tasks pending" drawer). Red first: the cells were plain text.
  it('BPA148_aTasksPendingCellOpensTheTasksBehindIt', async () => {
    open('leadership', {}, '/tasks-pending'); // BPA-148: Tasks pending is its own page
    const user = userEvent.setup();
    const section = await region('Tasks pending');
    const table = await within(section).findByRole('table', { name: 'Open tasks by department, persona and waiting time' });

    await user.click(within(table).getByRole('button', { name: 'Time & Method Analyst · Confirm Work Pack · 48–72 h: 1' }));

    const drawer = screen.getByRole('dialog', { name: 'Time & Method Analyst · Confirm Work Pack · 48–72 h' });
    const rows = within(drawer).getAllByRole('row').slice(1);
    expect(
      rows.map((r) =>
        within(r)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      ),
    ).toEqual([['Time & Method Analyst', 'Confirm Work Pack', 'WP-000011', 'PRJ-139', '52 h']]);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /48–72 h/ })).not.toBeInTheDocument();
  });

  it('BPA118_aPersonaAndProjectCellOpensThatProjectsTasksOfThePersona', async () => {
    open('leadership', {}, '/tasks-pending'); // BPA-148: Tasks pending is its own page
    const user = userEvent.setup();
    const section = await region('Tasks pending');
    const table = await within(section).findByRole('table', { name: 'Open tasks by persona and project' });

    await user.click(within(table).getByRole('button', { name: 'Timekeeper, PRJ-139: 4 tasks' }));

    const drawer = screen.getByRole('dialog', { name: 'Timekeeper · PRJ-139' });
    expect(within(drawer).getByText('WP-000001')).toBeInTheDocument();
    expect(within(drawer).getByText('60 h')).toBeInTheDocument();
    expect(within(drawer).queryByText('WP-000020')).not.toBeInTheDocument();
  });

  // BPA-118 review fix (Ahsan, 8 Dec 2026): the Manpower page of a leadership user shows the same Manpower widget as its Dashboard (views, Required vs Available), not the persona's smaller one.
  it('BPA118_theManpowerPageOfLeadershipHasTheSameWidgetAsTheDashboard', async () => {
    open('leadership', {}, '/manpower');
    await screen.findByRole('heading', { level: 1, name: 'Manpower' });
    const user = userEvent.setup();

    expect(await screen.findByLabelText('View by')).toBeInTheDocument();
    expect(await screen.findByText(/^Required vs Available/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('View by'), 'Yard Supervisor');
  });

  it('BPA148_manpowerOverviewHasTheFourTilesAndTheCrewsByYardSupervisorAndACrewOpensThePeopleOfItsSupervisor', async () => {
    open('leadership', {}, '/manpower');
    const user = userEvent.setup();
    await screen.findByRole('heading', { level: 1, name: 'Manpower' });

    const table = await screen.findByRole('table', { name: 'Crews by Yard Supervisor' });
    for (const h of [
      'Yard Supervisor',
      'Project',
      'Crew',
      'Direct Hire',
      'Rental',
      'With hours',
      'Approved hours',
      'On leave next week',
    ]) {
      expect(within(table).getByRole('columnheader', { name: new RegExp(h) })).toBeInTheDocument();
    }
    expect(within(table).getByText('1,741 h')).toBeInTheDocument();
    for (const t of ['Workers with hours', 'Direct Hire', 'Rental', 'Utilization']) {
      expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    }
    await user.type(screen.getByLabelText('Search this table'), 'Yard Supervisor B');
    expect(within(table).queryByText('Synthetic Yard Supervisor A')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search this table'));

    await user.click(within(table).getByRole('button', { name: 'Synthetic Yard Supervisor A' }));
    expect(await screen.findByText('People · 2 of 3 with hours in the period')).toBeInTheDocument(); // E1 and E3 have that supervisor
    const people = screen.getByRole('table', { name: 'People' });
    expect(within(people).getByText('WP-000001 · Welding')).toBeInTheDocument();
    expect(within(people).queryByText('Worker E2')).not.toBeInTheDocument();
  });

  it('BPA118_theHeaderHasTheStageSegmentQuickPicksAndNotifications', async () => {
    open();
    const user = userEvent.setup();
    await region('Summary');

    await user.click(await screen.findByRole('button', { name: 'In Progress' }));
    expect(screen.getByRole('button', { name: 'Projects: 2 of 3 ▾' })).toBeInTheDocument(); // PRJ-139 and PRJ-142 are In Progress
    await user.click(screen.getByRole('button', { name: 'All stages' }));
    expect(screen.getByRole('button', { name: /Projects: All/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dates' }));
    expect(
      within(screen.getByRole('group', { name: 'Quick date ranges' }))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['This week (open)', 'Last week', 'Last 4 weeks', 'Month to date', 'Last 3 months']);

    await user.click(screen.getByRole('button', { name: 'Notifications' }));
    const drawer = await screen.findByRole('dialog', { name: 'Latest' });
    expect(within(drawer).getByText('1 time sheets waited more than 48 h; approvers reminded')).toBeInTheDocument();
    expect(within(drawer).getByText('1 locked weeks reopened by Project Managers')).toBeInTheDocument();
    expect(within(drawer).getByText('Week 46 locked')).toBeInTheDocument();
  });

  it('BPA148_theOtherStageListOffersTheFiveStagesAndNarrowsTheProjects', async () => {
    open();
    const user = userEvent.setup();
    await region('Summary');

    const list = await screen.findByRole('combobox', { name: 'Other stage' });
    expect(
      within(list)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Other stage…',
      'Quotation (0)',
      'Confirmed (0)',
      'Budgeted (0)',
      'Final Billing (0)',
      'Closed (0)',
      'Planned (1)', // a stage the read holds that is not one of the five is offered too
    ]);
    await user.selectOptions(list, 'Planned');
    expect(screen.getByRole('button', { name: 'Projects: 1 of 3 ▾' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'All stages' }));
    expect(screen.getByRole('button', { name: /Projects: All/ })).toBeInTheDocument();
  });

  it('BPA148_needsAttentionHasTheCountTheBusinessValueAndAClosablePanel', async () => {
    open();
    const user = userEvent.setup();
    const section = await region('Needs attention');

    expect(await within(section).findByText(/Business value:/)).toBeInTheDocument();
    const rows = await within(section).findAllByRole('button', { name: /, \d+$/ }); // the rows with a count
    expect(section.querySelector('.section-panel__count')?.textContent).toBe(String(rows.length));
    await user.click(within(section).getByRole('button', { name: /^Projects behind plan/ }));
    expect(screen.getByRole('dialog', { name: 'Projects behind plan' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Projects behind plan' })).not.toBeInTheDocument();
  });

  it('BPA148_theUtilizationRingFallsBackToTheLastLockedWeekWhenTheSelectedDatesHaveNoApprovedHours', async () => {
    open('leadership', {
      '/api/v1/me/dashboard/man-hours': (u) =>
        json(
          200,
          u.searchParams.get('from') === '2026-11-06'
            ? { ...MAN_HOURS, actualHours: 300 }
            : u.searchParams.get('from') === '2000-01-01'
              ? MAN_HOURS
              : { ...MAN_HOURS, actualHours: 0 },
        ),
      '/api/v1/me/dashboard/manpower': (u) =>
        json(200, { ...MANPOWER, workers: u.searchParams.get('from') === '2026-11-06' ? 10 : 0 }),
    });
    const progress = await region('Progress to date');

    expect(await within(progress).findByRole('img', { name: 'Utilization 50%' })).toBeInTheDocument(); // 300 h / (10 workers x 60 h x 1 week) of the last Locked week
    expect(within(progress).getByText('Approved hours of Week 46')).toBeInTheDocument();
    expect(within(progress).getByText('Earned and plan to locked Week 46 · actual approved hours to date')).toBeInTheDocument();
  });
});
