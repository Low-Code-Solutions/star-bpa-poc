import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { App } from '@/App';

// BPA-144 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-144.md): no widget in the portal shows "Demo data" (decision of Ahsan, 3 Dec 2026). The project data (the Leadership project list and the
// project page) is still simulated from WireMock, a fetch stub here, and carries no chip. For each of the twelve personas the test opens the dashboard and every page of the persona's menu
// (the modules of src/features/navigation/navigation.ts, copied below), and for leadership also the project list and the two project pages, and checks that the text "Demo data" is nowhere.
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

/** The modules of each persona (copied from navigation.ts MODULES_OF) and the route of each module. */
const MODULES_OF: Record<string, string[]> = {
  'time-method-analyst': ['wps', 'mh', 'projects'],
  'project-engineer': ['wps', 'projects'],
  'production-planner': ['wps', 'mp', 'mh', 'projects'],
  'production-team': ['wps', 'sheets', 'mp', 'projects'],
  'workpack-owner': ['wps', 'mh', 'projects'],
  supervisor: ['sheets', 'mp', 'mh', 'projects'],
  timekeeper: ['sheets', 'mp', 'mh', 'projects'],
  'production-supervisor': ['sheets', 'mp', 'mh', 'projects'],
  'ppc-team': ['wps', 'sheets', 'mp', 'mh', 'projects'],
  'project-manager': ['wps', 'mp', 'mh', 'projects'],
  'cost-controller': ['mh', 'projects'],
  leadership: ['wps', 'sheets', 'mp', 'mh', 'projects'],
};
const ROUTE: Record<string, string> = {
  wps: '/workpacks',
  sheets: '/timesheets',
  mp: '/manpower',
  mh: '/man-hours',
  projects: '/projects',
};

/** The paths the portal asked for, so a test can wait for a read it knows the page makes. */
let asked: string[] = [];

function open(group: string, path: string) {
  asked = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const p = url.pathname;
      asked.push(p);
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/api/v1/me/dashboard/projects') return json(200, { rows: PROJECT_LIST }); // BPA-118 checkpoint 2: the real reads, no WireMock
      if (p.startsWith('/api/v1/me/dashboard/projects/')) {
        const ref = p.slice('/api/v1/me/dashboard/projects/'.length);
        return ref === 'PRJ-142' ? json(200, NOT_LIVE) : ref === 'PRJ-139' ? json(200, LIVE) : json(403, {});
      }
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

/**
 * The page has drawn (a heading is there), the project reads it makes have been asked (they are the only place a chip could still appear, so the check never runs before them) and the stubbed
 * answers have rendered.
 */
async function settled(group: string, route: string) {
  await screen.findAllByRole('heading');
  // only leadership reads the project reads (the other personas' Projects page is the real master-data list)
  const read =
    group !== 'leadership'
      ? null
      : route === '/projects'
        ? '/api/v1/me/dashboard/projects'
        : route.startsWith('/projects/')
          ? '/api/v1/me/dashboard/projects/' + route.slice('/projects/'.length)
          : null;
  if (read) {
    await waitFor(() => expect(asked).toContain(read));
  }
  await new Promise((resolve) => setTimeout(resolve, 300));
}

describe('BPA-144 no "Demo data" anywhere', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each(Object.keys(MODULES_OF))(
    'BPA144_noPageShowsDemoDataFor_%s',
    async (group) => {
      const routes = ['/', ...MODULES_OF[group].map((m) => ROUTE[m])];
      if (group === 'leadership') {
        routes.push('/projects/PRJ-139', '/projects/PRJ-142');
      }
      for (const route of routes) {
        cleanup();
        open(group, route);
        await settled(group, route);
        expect(screen.queryByText(/demo data/i), `${group} on ${route}`).not.toBeInTheDocument();
      }
    },
    60_000,
  );
});
