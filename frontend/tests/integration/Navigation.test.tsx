import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-126: one menu and breadcrumbs (docs/ui-prototype/03-Personas-all.html; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-126.md). The Jira user names ("sv.user")
// are the prototype's; the portal's personas are the eleven Camunda groups (docs/04), so "sv.user" is `supervisor` here (C8). The backend is a fetch stub that answers
// like the real reads do for the persona; the real 403s of the group rules are proved by the backend tests (the plan says so for scenario 7). Scenario 2 (Leadership) has
// no persona in personas.yaml: its test uses a stubbed session and the story is reported as NOT MET until the persona exists (6 of 7; C9).
const BOOK = {
  key: '2251799813692500',
  name: 'Book hours',
  elementId: 'UserTask_BookHours',
  processInstanceKey: '2251799813692400',
  workpackNumber: 'WP-000457',
  creationDate: '2026-11-17T06:00:00Z',
};
const SCHEDULE = {
  key: '2251799813693000',
  name: 'Schedule Work Pack',
  elementId: 'UserTask_ScheduleWorkPack',
  processInstanceKey: '2251799813692900',
  workpackNumber: 'WP-000480',
  creationDate: '2026-11-17T06:00:00Z',
};
const SHEET = '11111111-1111-1111-1111-111111111111';

const ROWS = [
  {
    workpackNumber: 'WP-000480',
    activityRef: 'A-2201',
    drawingRef: 'DWG-118',
    departmentRef: 'Fabrication',
    projectRef: 'PRJ-139',
    status: 'Released',
    assignmentState: 'Assigned',
    plannedStartDate: null,
    plannedEndDate: null,
    approvedPct: null,
    approvedWeekEnding: null,
    earnedManhours: null,
  },
  {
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
  },
];

const DETAIL = {
  summary: { ...ROWS[1], plannedStartDate: '2026-11-03', plannedEndDate: '2026-11-06' },
  overview: { completionDate: '2026-12-31', phases: [{ phase: 'Cutting', manhours: 80 }], materials: [] },
  workers: [],
  hours: { lines: [], totalHours: 0 },
  progress: [],
};

type Options = { tasksStatus?: number };

function fakeBackend(groups: string[], { tasksStatus = 200 }: Options = {}) {
  const json = (status: number, body: unknown, type = 'application/json') =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });
  const mine = groups.includes('supervisor') ? [BOOK] : groups.includes('production-planner') ? [SCHEDULE] : [];
  const fetchMock = vi.fn(async (input: Request) => {
    const url = new URL(input.url);
    const path = url.pathname;
    if (path === '/api/v1/me') {
      return json(200, { username: groups[0], groups });
    }
    if (path === '/api/v1/me/projects') {
      return json(200, [{ projectRef: 'PRJ-139' }]);
    }
    if (path === '/api/v1/tasks') {
      return tasksStatus === 200
        ? json(200, mine)
        : json(
            tasksStatus,
            { status: tasksStatus, title: 'Forbidden', detail: 'Your groups do not allow this call' },
            'application/problem+json',
          );
    }
    if (path === `/api/v1/tasks/${BOOK.key}`) {
      return json(200, { ...BOOK, variables: {}, validationMessages: [] });
    }
    if (path === `/api/v1/tasks/${SCHEDULE.key}`) {
      return json(200, { ...SCHEDULE, variables: {}, validationMessages: [] });
    }
    if (path === '/api/v1/digital-timesheets') {
      return json(200, [
        {
          id: SHEET,
          employeeRef: 'E1021',
          workpackNumber: 'WP-000457',
          projectRef: 'PRJ-139',
          wbsRef: '11031',
          activityRef: 'A-2201',
          submissionStatus: 'Draft',
        },
      ]);
    }
    if (path === `/api/v1/digital-timesheets/${SHEET}/lines`) {
      return json(200, {
        timesheetId: SHEET,
        employeeRef: 'E1021',
        workpackNumber: 'WP-000457',
        submissionStatus: 'Draft',
        phases: ['Cutting'],
        openWeekStart: '2026-11-13',
        today: '2026-11-18',
        lines: [],
      });
    }
    if (path === '/api/v1/me/dashboard/time-sheets') {
      return json(200, {
        from: '2026-11-13',
        to: '2026-11-19',
        yardSupervisors: ['Yard A'],
        rows: [
          {
            id: SHEET,
            workpackNumber: 'WP-000457',
            yardSupervisor: 'Yard A',
            workDate: '2026-11-17',
            hours: 8,
            status: 'Draft',
            phase: 'Cutting',
          },
          {
            id: '4a1d8b63-0f2d-4e7f-9e63-1b2c3d4e5f60',
            workpackNumber: 'WP-000009',
            yardSupervisor: 'Yard A',
            workDate: '2026-11-17',
            hours: 6,
            status: 'Approved',
            phase: 'Welding',
          },
        ],
      });
    }
    if (path === '/api/v1/workpacks') {
      const wanted = url.searchParams.getAll('status');
      return json(200, wanted.length ? ROWS.filter((r) => wanted.includes(r.status)) : ROWS);
    }
    if (path === '/api/v1/workpacks/WP-001201') {
      return json(200, DETAIL);
    }
    if (path === '/api/v1/workpacks/WP-001201/history') {
      return json(200, { items: [], total: 0 });
    }
    if (path === '/api/v1/workpacks/WP-001201/open-tasks') {
      return json(200, []);
    }
    return json(404, {});
  });
  return { fetchMock };
}

async function open(path: string, groups: string[], options: Options = {}) {
  vi.stubGlobal('fetch', fakeBackend(groups, options).fetchMock);
  window.history.pushState({}, '', path);
  const user = userEvent.setup();
  render(<App />);
  return { user };
}

const MENU = [
  'Dashboard',
  'My tasks',
  'Messages',
  'Tasks pending',
  'Work Packs',
  'Time sheets',
  'Manpower',
  'Man-hours',
  'Projects',
];

/** The labels of the side menu in order (a badge on "My tasks" is ignored). */
function menuLabels() {
  const nav = screen.getAllByRole('navigation', { name: 'Main' })[0];
  return within(nav)
    .getAllByRole('link')
    .map((link) => MENU.find((label) => link.textContent?.startsWith(label)) ?? link.textContent);
}

const breadcrumb = () => screen.getByRole('navigation', { name: 'Breadcrumb' });

describe('Menu and breadcrumbs (BPA-126)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-123';
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('BPA126_menuOrderAndRoleItems', async () => {
    await open('/', ['supervisor']); // "sv.user"
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });

    expect(menuLabels()).toEqual([
      'Dashboard',
      'My tasks',
      'Tasks pending',
      'Messages',
      'Time sheets',
      'Manpower',
      'Man-hours',
      'Projects',
    ]); // BPA-147 CP5: Messages after My tasks (changed on purpose); BPA-148: Tasks pending after My tasks (changed on purpose)
  });

  // NOT MET in the running portal: there is no `leadership` user or group in personas.yaml (C9). The stub shows what the menu will be.
  it('BPA126_leadershipMenu', async () => {
    await open('/', ['leadership']); // "leader.user"
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });

    expect(menuLabels()).toEqual([
      'Dashboard',
      'Tasks pending',
      'Work Packs',
      'Time sheets',
      'Manpower',
      'Man-hours',
      'Projects',
    ]);
  });

  it('BPA118_theLeadershipTasksPendingItemOpensTheTasksPendingPage', async () => {
    // BPA-148 (Ahsan, 10 Dec 2026): the Tasks pending section is its own page; the menu item used to scroll the Dashboard to it (changed on purpose)
    const { user } = await open('/', ['leadership']);
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
    expect(screen.queryByRole('heading', { level: 2, name: 'Tasks pending' })).not.toBeInTheDocument();

    await user.click(within(screen.getAllByRole('navigation', { name: 'Main' })[0]).getByRole('link', { name: 'Tasks pending' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks pending' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/tasks-pending');
  });

  it('BPA126_breadcrumbOnADetailScreen', async () => {
    const { user } = await open('/workpacks', ['production-planner']);

    await user.click(await screen.findByRole('link', { name: 'View WP-001201' }));
    await screen.findByRole('heading', { name: 'Work Pack WP-001201' });

    expect(breadcrumb().textContent).toBe('Dashboard›Work Packs›WP-001201');
    expect(within(breadcrumb()).getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(within(breadcrumb()).getByRole('link', { name: 'Work Packs' })).toBeInTheDocument();
    expect(within(breadcrumb()).queryByRole('link', { name: 'WP-001201' })).not.toBeInTheDocument();
    expect(within(breadcrumb()).getByText('WP-001201')).toHaveAttribute('aria-current', 'page');
  });

  it('BPA126_taskOpenedFromAListKeepsItsOrigin', async () => {
    const { user } = await open('/timesheets', ['supervisor']);

    await user.click(await screen.findByRole('button', { name: 'Book hours WP-000457' }));
    await screen.findByRole('heading', { name: 'Book daily hours' });

    expect(breadcrumb().textContent).toBe('Dashboard›Time sheets›Book daily hours');
    await user.click(within(breadcrumb()).getByRole('link', { name: 'Time sheets' }));

    expect(await screen.findByRole('button', { name: 'Book hours WP-000457' })).toBeInTheDocument(); // the Time sheets list again
    expect(screen.queryByRole('heading', { name: 'Book daily hours' })).not.toBeInTheDocument();
  });

  it('BPA126_subPageKeepsTheParentHighlighted', async () => {
    await open('/workpacks/schedule', ['production-planner']);
    await screen.findByRole('heading', { level: 1, name: 'Schedule' });

    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0];
    expect(within(nav).getByRole('link', { name: /^Work Packs/ })).toHaveAttribute('aria-current', 'page');
    expect(breadcrumb().textContent).toBe('Dashboard›Work Packs›Schedule');
  });

  it('BPA126_noBreadcrumbOnTheDashboard', async () => {
    await open('/', ['supervisor']);
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });

    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
  });

  it('BPA126_pageOutsideTheRoleIsRefused', async () => {
    await open('/timesheets', ['project-engineer']); // "pe.user"

    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/');
    expect(menuLabels()).not.toContain('Time sheets');
  });

  // --- not scenarios (plan BPA-126) --------------------------------------------------------------------------------------------

  it('every persona sees the menu of the table, in order', async () => {
    const TABLE: Record<string, string[]> = {
      'time-method-analyst': ['Dashboard', 'My tasks', 'Tasks pending', 'Messages', 'Work Packs', 'Man-hours', 'Projects'],
      'project-engineer': ['Dashboard', 'My tasks', 'Tasks pending', 'Messages', 'Work Packs', 'Projects'],
      'production-planner': [
        'Dashboard',
        'My tasks',
        'Tasks pending',
        'Messages',
        'Work Packs',
        'Manpower',
        'Man-hours',
        'Projects',
      ],
      'production-team': [
        'Dashboard',
        'My tasks',
        'Tasks pending',
        'Messages',
        'Work Packs',
        'Time sheets',
        'Manpower',
        'Projects',
      ],
      'workpack-owner': ['Dashboard', 'My tasks', 'Tasks pending', 'Messages', 'Work Packs', 'Man-hours', 'Projects'],
      supervisor: ['Dashboard', 'My tasks', 'Tasks pending', 'Messages', 'Time sheets', 'Manpower', 'Man-hours', 'Projects'],
      timekeeper: ['Dashboard', 'My tasks', 'Tasks pending', 'Messages', 'Time sheets', 'Manpower', 'Man-hours', 'Projects'],
      'production-supervisor': [
        'Dashboard',
        'My tasks',
        'Tasks pending',
        'Messages',
        'Time sheets',
        'Manpower',
        'Man-hours',
        'Projects',
      ],
      'ppc-team': [
        'Dashboard',
        'My tasks',
        'Tasks pending',
        'Messages',
        'Work Packs',
        'Time sheets',
        'Manpower',
        'Man-hours',
        'Projects',
      ],
      'project-manager': [
        'Dashboard',
        'My tasks',
        'Tasks pending',
        'Messages',
        'Work Packs',
        'Manpower',
        'Man-hours',
        'Projects',
      ],
      'cost-controller': ['Dashboard', 'My tasks', 'Tasks pending', 'Messages', 'Man-hours', 'Projects'],
    };
    for (const [group, expected] of Object.entries(TABLE)) {
      await open('/', [group]);
      await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
      expect(menuLabels(), group).toEqual(expected);
      cleanup();
    }
  });

  it('the My tasks item shows the number of open tasks', async () => {
    await open('/', ['supervisor']);
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });

    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0];
    await waitFor(() => expect(within(nav).getByRole('link', { name: /^My tasks/ })).toHaveTextContent('1'));
  });

  it('Manpower and Man-hours are refused for a persona without them', async () => {
    await open('/manpower', ['project-engineer']);
    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
    cleanup();

    await open('/man-hours', ['project-engineer']);
    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
  });

  it('Project assignments is the PPC Team action under Projects, and other personas are refused', async () => {
    await open('/projects/assignments', ['ppc-team']);
    expect(await screen.findByRole('heading', { level: 1, name: 'Project assignments' })).toBeInTheDocument();
    expect(breadcrumb().textContent).toBe('Dashboard›Projects›Project assignments');
    cleanup();

    await open('/projects/assignments', ['supervisor']);
    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
  });

  it('the old /users route is gone', async () => {
    await open('/users', ['ppc-team']);

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Users and projects|Project assignments/ })).not.toBeInTheDocument();
  });

  it("Time sheets has one table, with a Book hours icon on the rows of the Supervisor's Work Pack that has an open task", async () => {
    await open('/timesheets', ['supervisor']);

    const table = await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' }); // BPA-146: the second table ("Digital Time sheet", "Ready to book") is gone
    expect(screen.getAllByRole('table')).toHaveLength(1);
    const row = within(table).getByText('WP-000457').closest('tr') as HTMLElement;
    expect(within(row).getByRole('button', { name: 'Book hours WP-000457' })).toBeInTheDocument();
    expect(
      within(within(table).getByText('WP-000009').closest('tr') as HTMLElement).queryByRole('button', { name: /Book hours/ }), // changed on purpose (BPA-148): every row now has a View button
    ).not.toBeInTheDocument();
  });

  it('a 403 of a page read shows the same access page', async () => {
    await open('/timesheets', ['supervisor'], { tasksStatus: 403 });

    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
  });

  it('Work Packs › Schedule lists the Released and In Progress Work Packs and its Schedule action opens the task', async () => {
    const { user } = await open('/workpacks/schedule', ['production-planner']);

    const row = (await screen.findByText('WP-000480')).closest('tr') as HTMLElement;
    expect(screen.getByText('WP-001201')).toBeInTheDocument(); // BPA-146: In Progress Work Packs are listed too (the prototype), with "View"
    await user.click(within(row).getByRole('button', { name: /Schedule/ }));

    expect(await screen.findByRole('heading', { name: 'Schedule Work Pack' })).toBeInTheDocument();
    expect(breadcrumb().textContent).toBe('Dashboard›Work Packs›Schedule›Schedule Work Pack');
  });

  // BPA-146 (Ahsan, 4 Dec 2026): a back chevron above the breadcrumb on every page that is below a top-level page (Dashboard › Page › Where you are), instead of a "Back to ..." text link.
  describe('the back chevron', () => {
    it('BPA146_aWorkPackDetailHasABackChevronAboveTheBreadcrumbAndNoTextLink', async () => {
      await open('/workpacks/WP-001201', ['production-planner']);
      const back = await screen.findByRole('link', { name: 'Back to Work Packs' });
      expect(back).toHaveAttribute('href', '/workpacks');
      expect(back).toHaveAttribute('title', 'Back');
      expect(back.querySelector('svg')).not.toBeNull();
      // above the breadcrumb: it comes first in the page header
      expect(back.compareDocumentPosition(breadcrumb()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.queryByRole('link', { name: 'Back to the Work Packs list' })).not.toBeInTheDocument();
    });

    it('BPA146_theChevronGoesBackToTheParentPage', async () => {
      const { user } = await open('/workpacks/WP-001201', ['production-planner']);
      await user.click(await screen.findByRole('link', { name: 'Back to Work Packs' }));
      expect(await screen.findByRole('table', { name: 'Work Packs' })).toBeInTheDocument();
      expect(window.location.pathname).toBe('/workpacks');
    });

    it('BPA146_aSubPageHasItToo', async () => {
      await open('/workpacks/schedule', ['production-planner']);
      const back = await screen.findByRole('link', { name: 'Back to Work Packs' });
      expect(back).toHaveAttribute('href', '/workpacks');
    });

    it('BPA146_aTopLevelPageHasNoChevron', async () => {
      await open('/workpacks', ['production-planner']);
      await screen.findByRole('heading', { level: 1, name: 'Work Packs' });
      expect(screen.queryByRole('link', { name: /^Back to/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Back to/ })).not.toBeInTheDocument();
    });

    it('BPA146_theDashboardHasNoChevron', async () => {
      await open('/', ['supervisor']);
      await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
      expect(screen.queryByRole('link', { name: /^Back to/ })).not.toBeInTheDocument();
    });

    it('BPA146_aTaskOpenedInPlaceHasAChevronThatClosesItLikeTheBreadcrumbItem', async () => {
      const { user } = await open('/timesheets', ['supervisor']);
      await user.click(await screen.findByRole('button', { name: 'Book hours WP-000457' }));
      await screen.findByRole('heading', { name: 'Book daily hours' });
      await user.click(screen.getByRole('link', { name: 'Back to Time sheets' }));
      expect(await screen.findByRole('button', { name: 'Book hours WP-000457' })).toBeInTheDocument(); // the Time sheets list again
      expect(screen.queryByRole('heading', { name: 'Book daily hours' })).not.toBeInTheDocument();
    });
  });
});
