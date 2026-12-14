import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-131: Leadership reads a project on one page (docs/ui-prototype/02-Leadership-dashboard.html, the project detail `pd`; the story replaces the template's tabs by one page and a
// side menu; U-D92; plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-131.md). No project read exists and every real read that could feed it is refused for the leadership
// persona (LeadershipScopeFilter), so the Project list and the page are WireMock demo data, a fetch stub here (plan section 3). The Gherkin's FC-2026-001 and FC-2026-090 are
// PRJ-139 (live) and PRJ-142 (not live) here (plan Q7).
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
    ...(i === 1
      ? {
          crew: [
            { badgeNo: 'E3001', name: 'Worker E3001', position: 'Fitter', estimatedHours: 40 },
            { badgeNo: 'E3002', name: 'Worker E3002', position: 'Welder', estimatedHours: 48 },
          ],
        }
      : {}),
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

const SECTIONS = [
  'Facilities',
  'Activities',
  'Work Packs',
  'Hours by week and status',
  'Workers',
  'Materials and drawings',
  'Weekly progress',
  'CBS man-hours',
  'History',
];
const MENU = [
  'Overview',
  'Facilities',
  'Activities',
  'Work Packs',
  'Production Time Sheet',
  'Manpower',
  'Materials & Drawings',
  'Weekly Progress',
  'Cost Control',
  'History',
];

type Stubs = { project?: (ref: string) => Response };
let projectReads: URL[] = [];
let mockCalls: string[] = [];
let personaHeaders: (string | null)[] = [];
let observers: { callback: IntersectionObserverCallback; targets: Element[] }[] = [];
const scrollSpy = vi.fn();

function open(group: string, path: string, stubs: Stubs = {}) {
  projectReads = [];
  mockCalls = [];
  personaHeaders = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const p = url.pathname;
      if (p === '/api/v1/me') {
        return json(200, { username: group, groups: [group] });
      }
      if (p === '/api/v1/business-date') {
        return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      }
      if (p === '/api/v1/me/projects') {
        return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      }
      // BPA-118 checkpoint 3: the leadership dashboard draws every section, so its reads answer a valid empty body
      if (p === '/api/v1/me/dashboard/work')
        return json(200, { from: '2026-11-13', to: '2026-11-19', statuses: [], tasksPending: [] });
      if (p === '/api/v1/me/dashboard/man-hours')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workpacks: 0, estimatedHours: 0 });
      if (p === '/api/v1/me/dashboard/manpower')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workers: 0, directHire: 0, rental: 0 });
      if (p === '/api/v1/me/dashboard/work-pack-hours') return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] });
      if (p.startsWith('/mock/')) {
        mockCalls.push(p); // BPA-118 checkpoint 2: nothing of the project reads goes to WireMock any more
        return json(404, {});
      }
      if (p === '/api/v1/me/dashboard/projects') {
        personaHeaders.push(input.headers.get('X-Persona'));
        return json(200, { rows: PROJECT_LIST });
      }
      if (p.startsWith('/api/v1/me/dashboard/projects/')) {
        projectReads.push(url);
        personaHeaders.push(input.headers.get('X-Persona'));
        const ref = p.slice('/api/v1/me/dashboard/projects/'.length);
        if (stubs.project) {
          return stubs.project(ref);
        }
        return ref === 'PRJ-142' ? json(200, NOT_LIVE) : ref === 'PRJ-139' ? json(200, LIVE) : json(403, {}); // a project that is not the user's, or not there, is 403
      }
      if (p.startsWith('/api/v1/me/dashboard/workers/')) {
        return json(200, {
          badgeNo: p.slice('/api/v1/me/dashboard/workers/'.length),
          name: 'Worker E3001',
          position: 'Welder',
          employeeType: 'Direct Hire',
          department: 'Fabrication',
          onLeave: false,
          hours: [],
          timeSheets: [],
        });
      }
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

const region = (name: string) => screen.findByRole('region', { name });
const follows = (a: HTMLElement, b: HTMLElement) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const trail = async () => within(await screen.findByRole('navigation', { name: 'Breadcrumb' }));
const mainMenu = () => within(screen.getByRole('navigation', { name: 'Main' }));

describe('BPA-131 Leadership project on one page', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    observers = [];
    scrollSpy.mockClear();
    Element.prototype.scrollIntoView = scrollSpy;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        callback: IntersectionObserverCallback;
        targets: Element[] = [];
        constructor(callback: IntersectionObserverCallback) {
          this.callback = callback;
          observers.push(this);
        }
        observe(el: Element) {
          this.targets.push(el);
        }
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('BPA131_allSectionsOnOnePage', async () => {
    open('leadership', '/projects');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'View PRJ-139' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Project PRJ-139' })).toBeInTheDocument();
    const crumbs = await trail();
    expect(crumbs.getByRole('link', { name: 'Projects' })).toBeInTheDocument();
    expect(crumbs.getByText('Project PRJ-139')).toHaveAttribute('aria-current', 'page');
    for (const tile of ['Estimated', 'Earned', 'Δ vs plan', 'Actual']) {
      expect(await screen.findByRole('group', { name: tile })).toBeInTheDocument();
    }
    let previous: HTMLElement | null = null;
    for (const title of SECTIONS) {
      const section = await region(title);
      if (previous) {
        expect(follows(previous, section)).toBe(true); // the story's order
      }
      previous = section;
    }
  });

  it('BPA_theProjectPageListsShowTheNewestFirst', async () => {
    open('leadership', '/projects');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'View PRJ-139' }));

    const first = async (name: string) => {
      const section = await region(name);
      return within(within(section).getAllByRole('row')[1]).getAllByRole('cell')[0].textContent;
    };

    expect(await first('Work Packs')).toBe('WP-000022'); // the highest number is the newest Work Pack
    expect(await first('Weekly progress')).toBe('Week 47'); // the latest week
    expect(await first('History')).toBe('Week 47');
  });

  it('BPA118_aWorkPackRowOpensItsCrew', async () => {
    open('leadership', '/projects');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'View PRJ-139' }));
    const section = await region('Work Packs');
    // changed 8 Dec 2026 (newest first): WP-000001 is now on the last page, 17 to 22 of 22
    await within(section).findByText('1–8 of 22');
    await user.click(within(section).getByRole('button', { name: 'Next page' }));
    await user.click(within(section).getByRole('button', { name: 'Next page' }));

    await user.click(await within(section).findByRole('button', { name: 'Crew of WP-000001' }));

    const dialog = await screen.findByRole('dialog', { name: 'Crew of WP-000001' });
    expect(within(dialog).getByText('Worker E3001')).toBeInTheDocument();
    expect(within(dialog).getByText('Welder')).toBeInTheDocument();
    expect(within(dialog).getByText('48')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Crew of WP-000001' })).not.toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: 'Crew of WP-000002' })).not.toBeInTheDocument(); // nobody assigned: no crew to open
  });

  it('BPA131_noFiltersOnDetail', async () => {
    open('leadership', '/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Projects:/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Add PRJ-140 to the selection' })); // a dashboard filter is set
    const before = screen.getByRole('button', { name: /^Projects:/ }).textContent;

    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Projects' }));
    await user.click(await screen.findByRole('link', { name: 'View PRJ-139' }));

    await screen.findByRole('group', { name: 'Estimated' });
    expect(document.querySelector('.dash-pill')).toBeNull(); // no filter control
    expect(screen.queryByRole('button', { name: /Filter/ })).not.toBeInTheDocument();
    for (const u of projectReads) {
      expect([...u.searchParams.keys()]).toEqual([]); // no dates, no projects, no filter: the reference is the path (BPA-118 checkpoint 2)
    }
    // The page shows the stub's totals as they come: the proof that they are not narrowed is the read above (the reference is its only parameter). The story's Discipline filter does not exist
    // in the portal (BPA-130 built none), so the filters set here are the project picker's.
    expect(within(screen.getByRole('group', { name: 'Estimated' })).getByText('4000 h')).toBeInTheDocument();
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Dashboard' }));
    expect((await screen.findByRole('button', { name: /^Projects:/ })).textContent).toBe(before); // the filter is still set
  });

  it('BPA131_sideMenuScrollsAndHighlights', async () => {
    open('leadership', '/projects/PRJ-139');
    const user = userEvent.setup();
    await region('Weekly progress');

    const menu = mainMenu();
    expect(MENU.every((label) => menu.queryByRole('button', { name: label }))).toBe(true);
    await user.click(menu.getByRole('button', { name: 'Weekly Progress' }));

    expect(scrollSpy).toHaveBeenCalled();
    expect((scrollSpy.mock.contexts as Element[]).some((el) => el.id === 'pd-weekly-progress')).toBe(true);
    expect(menu.getByRole('button', { name: 'Weekly Progress' })).toHaveAttribute('aria-current', 'true');

    // a report while the click's smooth scroll is running (inside the 700 ms lock) does not move the highlight
    const inside = observers.find((o) => o.targets.some((t) => t.id === 'pd-top')) as (typeof observers)[number];
    act(() => {
      inside.callback(
        [{ target: document.getElementById('pd-top') as Element, isIntersecting: true } as IntersectionObserverEntry],
        inside as unknown as IntersectionObserver,
      );
    });
    expect(menu.getByRole('button', { name: 'Weekly Progress' })).toHaveAttribute('aria-current', 'true');
    // the user scrolls back to the top: the observer reports the first section (jsdom cannot scroll, so the observer is driven by hand)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 5000 }); // past the lock that ignores the observer while a smooth scroll runs
    const target = (id: string) => document.getElementById(id) as Element;
    const watcher = observers.find((o) => o.targets.some((t) => t.id === 'pd-top')) as (typeof observers)[number];
    act(() => {
      watcher.callback(
        [
          { target: target('pd-top'), isIntersecting: true } as IntersectionObserverEntry,
          { target: target('pd-weekly-progress'), isIntersecting: false } as IntersectionObserverEntry,
        ],
        watcher as unknown as IntersectionObserver,
      );
    });
    expect(menu.getByRole('button', { name: 'Overview' })).toHaveAttribute('aria-current', 'true');
    expect(menu.getByRole('button', { name: 'Weekly Progress' })).not.toHaveAttribute('aria-current', 'true');
  });

  it('BPA131_sectionPaging', async () => {
    open('leadership', '/projects/PRJ-139');
    const user = userEvent.setup();

    const section = await region('Work Packs');
    expect(await within(section).findByText('1–8 of 22')).toBeInTheDocument();
    const table = within(section).getByRole('table', { name: 'Work Packs' });
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 8);
    // changed 8 Dec 2026 (newest first): the first page holds the eight highest numbers
    expect(within(table).getByText('WP-000015')).toBeInTheDocument();
    expect(within(table).queryByText('WP-000014')).not.toBeInTheDocument();

    await user.click(within(section).getByRole('button', { name: 'Next page' }));

    expect(within(section).getByText('9–16 of 22')).toBeInTheDocument();
    expect(within(table).getByText('WP-000014')).toBeInTheDocument();
  });

  it('BPA131_projectWithoutLiveData', async () => {
    open('leadership', '/projects/PRJ-142');

    expect(await screen.findByText('No POC activity · only In Progress projects have live data')).toBeInTheDocument();
    const block = screen.getByRole('table', { name: /Stage/ });
    expect(within(block).getByText('Planned')).toBeInTheDocument();
    expect(within(block).getByText('Skid')).toBeInTheDocument();
    expect(within(block).getByText('CRPO-142')).toBeInTheDocument();
    for (const title of SECTIONS) {
      expect(screen.queryByRole('region', { name: title })).not.toBeInTheDocument(); // no empty sections
    }
    expect(screen.queryByRole('group', { name: 'Estimated' })).not.toBeInTheDocument();
  });

  // BPA-118 checkpoint 2: the project reads are the backend's, scoped to the user (decision of the Build Lead, 7 Dec 2026)
  it('BPA118_theProjectReadsGoToTheBackendWithNoMockAndNoPersonaHeader', async () => {
    open('leadership', '/projects');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'View PRJ-139' }));
    await screen.findByRole('group', { name: 'Estimated' });

    expect(projectReads).toHaveLength(1);
    expect(mockCalls).toEqual([]);
    expect(personaHeaders.every((h) => h === null)).toBe(true);
  });

  it('BPA118_aLiveProjectWithNoSectionsYetShowsItsIdentityAndTotalsOnly', async () => {
    const {
      facilities,
      activities,
      workpacks,
      hoursByWeek,
      workers,
      materials,
      weeklyProgress,
      cbs,
      history,
      ...identityAndTotals
    } = LIVE;
    void [facilities, activities, workpacks, hoursByWeek, workers, materials, weeklyProgress, cbs, history];
    open('leadership', '/projects/PRJ-139', { project: () => json(200, identityAndTotals) });

    expect(await screen.findByRole('group', { name: 'Estimated' })).toBeInTheDocument();
    for (const title of SECTIONS) {
      expect(screen.queryByRole('region', { name: title })).not.toBeInTheDocument(); // no empty tables
    }
  });

  it('BPA118_aLiveProjectWithNoTotalsShowsNoTiles', async () => {
    const { totals, ...noTotals } = LIVE;
    void totals;
    open('leadership', '/projects/PRJ-139', { project: () => json(200, noTotals) });

    expect(await screen.findByRole('heading', { level: 1, name: 'Project PRJ-139' })).toBeInTheDocument();
    expect(await region('Facilities')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Estimated' })).not.toBeInTheDocument();
  });

  // Extras (plan section 6).
  it('BPA131_noBlockSaysDemoData', async () => {
    // BPA-144 (changed from "every block says Demo data"; decision of Ahsan, 3 Dec 2026): the project data is still simulated from WireMock and carries no chip
    open('leadership', '/projects/PRJ-139');
    for (const title of SECTIONS) {
      expect(within(await region(title)).queryByText('Demo data')).not.toBeInTheDocument();
    }
  });

  it('BPA131_anErrorShowsTryAgainAndRetries', async () => {
    let calls = 0;
    open('leadership', '/projects/PRJ-139', { project: () => (++calls === 1 ? json(500, {}) : json(200, LIVE)) });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('group', { name: 'Estimated' })).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('BPA131_anUnknownProjectSaysProjectNotFound', async () => {
    open('leadership', '/projects/PRJ-999');
    expect(await screen.findByText('Project not found')).toBeInTheDocument();
  });

  it('BPA131_theLoadingStateShowsFirst', async () => {
    open('leadership', '/projects/PRJ-139');
    expect(await screen.findByRole('status')).toHaveTextContent('Loading the latest approved data…');
    expect(await screen.findByRole('group', { name: 'Estimated' })).toBeInTheDocument();
  });

  it('BPA131_anotherPersonaIsRefused', async () => {
    for (const group of ['supervisor', 'ppc-team']) {
      open(group, '/projects/PRJ-139');
      expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
      expect(projectReads).toHaveLength(0);
      cleanup();
    }
  });

  it('BPA131_aWorkerRowOpensTheWorkerDetailWithTheProjectInTheTrail', async () => {
    open('leadership', '/projects/PRJ-139');
    const user = userEvent.setup();

    const workers = await region('Workers');
    await user.click(within(workers).getByRole('link', { name: 'View Worker E3001' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Worker E3001' })).toBeInTheDocument();
    const crumbs = await trail();
    await waitFor(() => expect(crumbs.getByRole('link', { name: 'Project PRJ-139' })).toBeInTheDocument());
    expect(crumbs.getByRole('link', { name: 'Projects' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/manpower/E3001');
  });

  it('BPA131_theLeadershipProjectListHasTheTemplateColumns', async () => {
    open('leadership', '/projects');

    const table = await screen.findByRole('table', { name: 'Project list' });
    const head = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(head.slice(0, 10)).toEqual([
      'Project',
      'Stage',
      'Health',
      'Facility Type',
      'CRPO No.',
      'Work Packs',
      'Estimated',
      'Earned %',
      'Δ vs plan (h)',
      'Actual',
    ]);
    expect(within(table).getByText('Project PRJ-142')).toBeInTheDocument();
  });

  // Guard (passes before the code): another persona's Projects page is unchanged.
  it('BPA131_theProjectsPageOfAnotherPersonaIsUnchanged', async () => {
    open('supervisor', '/projects');
    expect(await screen.findByRole('region', { name: 'Projects and master data' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Project list' })).not.toBeInTheDocument();
  });
});
