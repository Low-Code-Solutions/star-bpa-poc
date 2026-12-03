import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';

// BPA-145 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-145.md): the sidebar shows only what the persona may open, for all twelve personas, and a page action is rendered only for the
// persona that may use it. The expected menus are written out here on purpose (not read from navigation.ts), so the test fails when the table and the intent differ. The per-persona list is an
// ASSUMPTION until Khitaba confirms (the U-D87 table is not in the repo). Decision of Ahsan, 3 Dec 2026: a hidden item is not rendered at all; where the prototype shows an item the backend refuses
// (leadership with Work Packs, Time sheets, Manpower and Man-hours), the backend wins and the item goes.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const rows = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i + 1));
const pad = (i: number) => String(i).padStart(6, '0');

const PROJECT_LIST = [
  {
    projectRef: 'PRJ-139',
    name: 'Project PRJ-139',
    stage: 'In Progress',
    health: 'On track',
    facilityType: 'Module',
    crpoNo: 'CRPO-139',
    live: true,
    workpacks: 22,
    estimatedHours: 4000,
    earnedPct: 40,
    deltaHours: -20,
    actualHours: 1500,
  },
  {
    projectRef: 'PRJ-142',
    name: 'Project PRJ-142',
    stage: 'Planned',
    health: 'Not started',
    facilityType: 'Skid',
    crpoNo: 'CRPO-142',
    live: false,
    workpacks: 0,
    estimatedHours: 0,
    earnedPct: 0,
    deltaHours: 0,
    actualHours: 0,
  },
];

const LIVE = {
  projectRef: 'PRJ-139',
  name: 'Project PRJ-139',
  stage: 'In Progress',
  health: 'On track',
  facilityType: 'Module',
  crpoNo: 'CRPO-139',
  live: true,
  totals: {
    estimatedHours: 4000,
    workpacks: 22,
    earnedHours: 1600,
    earnedPct: 40,
    week: 46,
    planHours: 1620,
    deltaHours: -20,
    actualHours: 1500,
    actualWeek: 47,
  },
  facilities: rows(3, (i) => ({
    facility: `FAC-${i}`,
    name: `Facility ${i}`,
    activities: 2,
    workpacks: 5,
    estimatedHours: 800,
    earnedPct: 40,
  })),
  activities: rows(4, (i) => ({
    activity: `ACT-${i}`,
    discipline: 'Piping',
    facility: 'FAC-1',
    wbs: `WBS-${i}`,
    cbs: `CBS-${i}`,
    workpacks: 4,
    estimatedHours: 500,
    earnedPct: 40,
    planPct: 41,
    deltaHours: -5,
  })),
  workpacks: rows(22, (i) => ({
    workpackNumber: `WP-${pad(i)}`,
    activity: 'ACT-1',
    status: 'In Progress',
    estimatedHours: 100,
    earnedHours: 40,
    actualHours: 42,
    workers: 3,
    dateToComplete: '2026-12-20',
  })),
  hoursByWeek: rows(3, (i) => ({
    week: `Week ${44 + i}`,
    draft: 0,
    withTimekeeper: 8,
    withProductionSupervisor: 4,
    withPpcTeam: 2,
    returned: 1,
    approved: 100,
  })),
  workers: rows(3, (i) => ({
    badgeNo: `E300${i}`,
    name: `Worker E300${i}`,
    position: 'Welder',
    employeeType: 'Direct Hire',
    department: 'Fabrication',
    yardSupervisor: 'Yard A',
    workpackPhase: 'WP-000001 · Welding',
    hours: 40,
  })),
  materials: rows(3, (i) => ({
    workpackNumber: `WP-${pad(i)}`,
    status: 'In Progress',
    materials: 'Pipe',
    traceabilityNo: `TRC-${i}`,
    drawing: `DWG-${i}`,
    drawingStatus: 'Approved',
    revisionNotice: 'None',
  })),
  weeklyProgress: rows(3, (i) => ({
    week: `Week ${44 + i}`,
    cutOff: '2026-11-19',
    earnedPct: 30 + i,
    planPct: 31 + i,
    earnedCumulative: 1000 + i,
    actualInWeek: 200,
    status: 'Locked',
  })),
  cbs: rows(3, (i) => ({
    cbs: `CBS-${i}`,
    activity: `ACT-${i}`,
    budgetHours: 500,
    earnedHours: 200,
    actualHours: 210,
    forecastHours: 520,
    varianceHours: 20,
  })),
  history: rows(3, (i) => ({ week: `Week ${44 + i}`, event: `Week ${44 + i} locked` })),
};
const NOT_LIVE = {
  projectRef: 'PRJ-142',
  name: 'Project PRJ-142',
  stage: 'Planned',
  health: 'Not started',
  facilityType: 'Skid',
  crpoNo: 'CRPO-142',
  live: false,
};

/** The expected sidebar of each persona, in order. */
const MENU_OF: Record<string, string[]> = {
  'time-method-analyst': ['Dashboard', 'My tasks', 'Work Packs', 'Man-hours', 'Projects'],
  'project-engineer': ['Dashboard', 'My tasks', 'Work Packs', 'Projects'],
  'production-planner': ['Dashboard', 'My tasks', 'Work Packs', 'Manpower', 'Man-hours', 'Projects'],
  'production-team': ['Dashboard', 'My tasks', 'Work Packs', 'Time sheets', 'Manpower', 'Projects'],
  'workpack-owner': ['Dashboard', 'My tasks', 'Work Packs', 'Man-hours', 'Projects'],
  supervisor: ['Dashboard', 'My tasks', 'Time sheets', 'Manpower', 'Man-hours', 'Projects'],
  timekeeper: ['Dashboard', 'My tasks', 'Time sheets', 'Manpower', 'Man-hours', 'Projects'],
  'production-supervisor': ['Dashboard', 'My tasks', 'Time sheets', 'Manpower', 'Man-hours', 'Projects'],
  'ppc-team': ['Dashboard', 'My tasks', 'Work Packs', 'Time sheets', 'Manpower', 'Man-hours', 'Projects'],
  'project-manager': ['Dashboard', 'My tasks', 'Work Packs', 'Manpower', 'Man-hours', 'Projects'],
  'cost-controller': ['Dashboard', 'My tasks', 'Man-hours', 'Projects'],
  leadership: ['Dashboard', 'Projects'],
};
const LABELS = ['Dashboard', 'My tasks', 'Tasks pending', 'Work Packs', 'Time sheets', 'Manpower', 'Man-hours', 'Projects'];

function open(group: string, path: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const p = url.pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/mock/api/v1/me/dashboard/projects') return json(200, { rows: PROJECT_LIST });
      if (p === '/mock/api/v1/me/dashboard/project') {
        const ref = url.searchParams.get('projectRef') ?? '';
        return ref === 'PRJ-142' ? json(200, NOT_LIVE) : ref === 'PRJ-139' ? json(200, LIVE) : json(404, {});
      }
      if (p === '/api/v1/me/dashboard/work')
        return json(200, { from: '2026-11-13', to: '2026-11-19', statuses: [], tasksPending: [] });
      if (p === '/api/v1/me/dashboard/man-hours')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workpacks: 0, estimatedHours: 0 });
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

/** The labels of the first (column) sidebar, in order; a badge on "My tasks" is ignored. */
async function sidebar() {
  const nav = (await screen.findAllByRole('navigation', { name: 'Main' }))[0];
  await waitFor(() => expect(within(nav).getAllByRole('link').length).toBeGreaterThan(0));
  return within(nav)
    .getAllByRole('link')
    .map((link) => LABELS.find((label) => link.textContent?.startsWith(label)) ?? link.textContent ?? '')
    .filter((label) => LABELS.includes(label));
}

describe('BPA-145 the sidebar of each persona', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each(Object.keys(MENU_OF))('BPA145_sidebarListsOnlyItsAllowedItems_%s', async (group) => {
    open(group, '/');
    expect(await sidebar()).toEqual(MENU_OF[group]);
  });

  it('BPA145_leadershipHasNoTimeSheetsManpowerManHoursWorkPacksOrTasksPending', async () => {
    open('leadership', '/');
    const items = await sidebar();
    for (const gone of ['Time sheets', 'Manpower', 'Man-hours', 'Work Packs', 'Tasks pending', 'My tasks']) {
      expect(items, gone).not.toContain(gone);
    }
    expect(items).toEqual(['Dashboard', 'Projects']);
  });

  it.each(['/timesheets', '/manpower', '/man-hours'])(
    'BPA145_aHiddenPageOpenedByUrlGivesTheAccessPage_leadership_%s',
    async (path) => {
      open('leadership', path);
      expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
    },
  );

  it('BPA145_theWorkPacksPageStaysOpenByUrlForAPersonaWithoutTheItem', async () => {
    // BPA-72/73/77: every group may read the Work Packs list; the menu hides it for the supervisor, the page stays open
    open('supervisor', '/workpacks');
    expect(await screen.findByRole('heading', { name: 'Work Packs' })).toBeInTheDocument();
    expect(screen.queryByText("You don't have access to this page")).not.toBeInTheDocument();
  });
});

describe('BPA-145 a page action is rendered only for the persona that may use it', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA145_theStartWorkPackRequestIsRenderedForThePersonaThatMayCreate', async () => {
    open('time-method-analyst', '/');
    expect(await screen.findByRole('button', { name: 'Start Work Pack request' })).toBeInTheDocument();
  });

  it('BPA145_noStartWorkPackRequestForAPersonaThatMayNotCreate', async () => {
    open('ppc-team', '/');
    await sidebar();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByRole('button', { name: 'Start Work Pack request' })).not.toBeInTheDocument();
  });

  it('BPA145_noPrintWorkPacksLinkForAPersonaThatMayNotPrint', async () => {
    open('ppc-team', '/workpacks');
    await screen.findByRole('heading', { name: 'Work Packs' });
    expect(screen.queryByRole('link', { name: 'Print Work Packs' })).not.toBeInTheDocument();
  });

  it('BPA145_noProjectAssignmentsLinkForAPersonaThatMayNotAssign', async () => {
    open('project-manager', '/projects');
    await screen.findByRole('heading', { name: 'Projects' });
    expect(screen.queryByRole('link', { name: 'Project assignments' })).not.toBeInTheDocument();
  });

  it('BPA145_theLeadershipProjectPageHasNoWorkerViewLink', async () => {
    // the Worker page is a Manpower page and the Worker read is refused for leadership: the project page links to neither
    open('leadership', '/projects/PRJ-139');
    await screen.findAllByRole('heading', { level: 2 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryAllByLabelText(/^View Worker /)).toHaveLength(0);
  });
});
