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
    { phase: 'Cutting', estimatedHours: 600, actualHours: 200 },
    { phase: 'Welding', estimatedHours: 400, actualHours: 180 },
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
};
const WORK_PACK_HOURS = {
  from: '2026-11-13',
  to: '2026-11-19',
  rows: [
    {
      workpackNumber: 'WP-000001',
      projectRef: 'PRJ-139',
      phases: ['Cutting'],
      estimatedHours: 700,
      earnedHours: 250,
      actualHours: 300,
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
    },
    {
      projectRef: 'PRJ-140',
      name: 'Synthetic Package B',
      stage: 'Planned',
      health: 'Not started',
      facilityType: 'Skid',
      crpoNo: 'C-2',
      live: false,
    },
    { projectRef: 'PRJ-142', name: 'Synthetic Package C', stage: 'In Progress', health: 'On track', live: true },
  ],
};

const SECTIONS = [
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

let paths: string[] = [];
let personaHeaders: (string | null)[] = [];

function open(group = 'leadership', stubs: Record<string, () => Response> = {}) {
  paths = [];
  personaHeaders = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      paths.push(p);
      personaHeaders.push(input.headers.get('X-Persona'));
      if (stubs[p]) return stubs[p]();
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects')
        return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }, { projectRef: 'PRJ-142' }]);
      if (p === '/api/v1/me/dashboard/work') return json(200, WORK);
      if (p === '/api/v1/me/dashboard/man-hours') return json(200, MAN_HOURS);
      if (p === '/api/v1/me/dashboard/manpower') return json(200, MANPOWER);
      if (p === '/api/v1/me/dashboard/work-pack-hours') return json(200, WORK_PACK_HOURS);
      if (p === '/api/v1/me/dashboard/projects') return json(200, PROJECTS);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/');
  render(<App />);
}

const rowOf = (section: HTMLElement, label: string) => within(section).getByText(label).closest('.donut-row') as HTMLElement;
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

  it('BPA118_theLeadershipDashboardShowsTheNineSectionsInThePrototypeOrder', async () => {
    open();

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
        'Up to Week 46: earned man-hours are 5 points behind the P6 plan; actual hours are 9% above earned.',
      ),
    ).toBeInTheDocument();
  });

  it('BPA118_progressShowsTheVerdictAndTheUtilization', async () => {
    open();

    const progress = await region('Progress to date');

    expect(await within(progress).findByText('5 points behind plan · 50 h to recover')).toBeInTheDocument();
    expect(within(progress).getByRole('img', { name: 'Utilization 63%' })).toBeInTheDocument(); // 380 h / (10 workers x 60 h x 1 week)
    expect(within(progress).getByText('10 workers')).toBeInTheDocument();
  });

  it('BPA118_theProjectsDonutRegroupsByStageHealthAndFacilityTypeAndHasNoYardOption', async () => {
    open();
    const user = userEvent.setup();
    const section = await region('Projects & Work Packs');

    await within(section).findByText('In Progress');
    expect(rowOf(section, 'In Progress')).toHaveTextContent('2');
    await user.click(within(section).getByRole('tab', { name: 'Facility Type' }));
    expect(rowOf(section, 'Module')).toHaveTextContent('1');
    expect(rowOf(section, 'Not set')).toHaveTextContent('1'); // PRJ-142 has no facility type
    expect(within(section).queryByRole('tab', { name: 'Yard' })).not.toBeInTheDocument(); // no source links a project to a yard
  });

  it('BPA118_theWorkPacksDonutSumsTheWorkPackRowsByProject', async () => {
    open();
    const user = userEvent.setup();
    const section = await region('Projects & Work Packs');

    await user.click(await within(section).findByRole('tab', { name: 'Estimated' }));
    await within(section).findByText('PRJ-139');

    expect(rowOf(section, 'PRJ-139')).toHaveTextContent('700 h');
    expect(rowOf(section, 'PRJ-140')).toHaveTextContent('300 h');
  });

  it('BPA118_tasksPendingIsAHeatTableByRoleAndStatus', async () => {
    open();

    const section = await region('Tasks pending');
    const table = await within(section).findByRole('table', { name: 'Tasks pending by role and status' });

    const row = within(table).getByRole('row', { name: /Confirm Work Pack/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Confirm Work Pack time-method-analyst', '3', '', '']);
    expect(within(section).queryByText(/overdue/i)).not.toBeInTheDocument(); // no task carries a due date
  });

  it('BPA118_manpowerRegroupsByPositionAndEmployeeType', async () => {
    open();
    const user = userEvent.setup();
    const section = await region('Manpower');

    expect(await within(section).findByText('Welder')).toBeInTheDocument();
    await user.click(within(section).getByRole('tab', { name: 'Employee Type' }));

    expect(within(section).getByText('Direct Hire')).toBeInTheDocument();
    expect(within(section).getByText('Rental')).toBeInTheDocument();
    expect(within(section).queryByText('Welder')).not.toBeInTheDocument();
  });

  it('BPA118_theLeadershipDashboardReadsOnlyTheRealReads', async () => {
    open();
    await region('Manpower');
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
        'Up to Week 46: earned man-hours are on or ahead of plan; actual hours are 3% above earned.',
      ),
    ).toBeInTheDocument();
    expect(reads.some((q) => q.get('to') === '2026-11-12' && q.get('from') !== '2026-11-13')).toBe(true); // a read that ends at the Locked week and starts before the range
  });

  it('BPA118_aProjectWithNoLockedWeekSaysSoInTheSummary', async () => {
    open('leadership', { '/api/v1/me/dashboard/work': () => json(200, { ...WORK, progress: { estimatedHours: 1000 } }) });

    const summary = await region('Summary');

    expect(await within(summary).findByText('No week is locked yet, so earned man-hours are not stated.')).toBeInTheDocument();
  });
});
