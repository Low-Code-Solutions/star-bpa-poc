import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';
import { sectionsFor } from '@/features/dashboard/sections';

// BPA-145 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-145.md; decision of Ahsan, Build Lead, 9 Dec 2026): the menu, the Dashboard sections and the direct URLs of the eleven
// non-leadership personas agree. The expected values are written out here on purpose (not read from navigation.ts or sections.ts), so the test fails when the tables and the intent differ.
// ASSUMPTION until Khitaba confirms: the U-D87 per-persona menu table is not in the repo (Q19); the lists below are the target Ahsan gave on 9 Dec 2026. Leadership is out of scope
// (BPA-118): its cells are fixed in LeadershipUnchanged.test.tsx.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A Work Pack detail, so the page renders (a stub that answers [] crashes it and the assertions pass on an empty page). */
const SUMMARY = {
  workpackNumber: 'WP-000001',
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
};
const DETAIL = {
  summary: SUMMARY,
  overview: { completionDate: '2026-12-31', phases: [{ phase: 'Cutting', manhours: 80 }], materials: [] },
  workers: [],
  hours: { lines: [], totalHours: 0 },
  progress: [],
};

const COMMON = ['Dashboard', 'My tasks', 'Tasks pending']; // BPA-148: Tasks pending after My tasks; Messages is last (Ahsan, 14 Dec 2026)
/** The expected sidebar of each persona, in order. */
const MENU_OF: Record<string, string[]> = {
  'time-method-analyst': [...COMMON, 'Work Packs', 'Man-hours', 'Projects', 'Messages'],
  'workpack-owner': [...COMMON, 'Work Packs', 'Man-hours', 'Projects', 'Messages'],
  'project-engineer': [...COMMON, 'Work Packs', 'Projects', 'Messages'],
  'production-planner': [...COMMON, 'Work Packs', 'Manpower', 'Man-hours', 'Projects', 'Messages'],
  'project-manager': ['Dashboard', 'My tasks', 'Work Packs', 'Manpower', 'Man-hours', 'Projects', 'Messages'], // no Tasks pending (Ahsan, 18 Dec 2026)
  'production-team': [...COMMON, 'Work Packs', 'Time sheets', 'Manpower', 'Projects', 'Messages'],
  supervisor: [...COMMON, 'Time sheets', 'Manpower', 'Man-hours', 'Projects', 'Messages'],
  timekeeper: [...COMMON, 'Time sheets', 'Manpower', 'Man-hours', 'Projects', 'Messages'],
  'production-supervisor': [...COMMON, 'Time sheets', 'Manpower', 'Man-hours', 'Projects', 'Messages'],
  'ppc-team': [...COMMON, 'Work Packs', 'Time sheets', 'Manpower', 'Man-hours', 'Projects', 'Messages'],
  'cost-controller': [...COMMON, 'Man-hours', 'Projects', 'Messages'],
};

/** U-D86: the Dashboard sections of each persona. BPA-148 (Ahsan, 10 Dec 2026): sections 6 (Tasks pending, now the Tasks pending page) and 7 to 9 are not on the Dashboard (they are the Man-hours and Manpower pages). */
const SECTIONS_OF: Record<string, number[]> = {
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

/** The pages that are the menu items of a module, by the label the sidebar shows (Projects is in every menu, so it is never refused). */
const PAGE_OF: Record<string, string> = {
  'Work Packs': '/workpacks',
  'Time sheets': '/timesheets',
  Manpower: '/manpower',
  'Man-hours': '/man-hours',
};
const DENIED = "You don't have access to this page";
const LABELS = [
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

function open(group: string, path: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/api/v1/workpacks/WP-000001') return json(200, DETAIL);
      if (p === '/api/v1/me/dashboard/work')
        return json(200, { from: '2026-11-13', to: '2026-11-19', statuses: [], tasksPending: [] });
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

/** The labels of the first (column) sidebar, in order; a badge is ignored. */
async function sidebar() {
  const nav = (await screen.findAllByRole('navigation', { name: 'Main' }))[0];
  await waitFor(() => expect(within(nav).getAllByRole('link').length).toBeGreaterThan(0));
  return within(nav)
    .getAllByRole('link')
    .map((link) => LABELS.find((label) => link.textContent?.startsWith(label)) ?? link.textContent ?? '')
    .filter((label) => LABELS.includes(label));
}

describe('BPA-145 the eleven personas', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each(Object.keys(MENU_OF))('BPA145_sidebarListsExactlyItsItems_%s', async (group) => {
    open(group, '/');
    expect(await sidebar()).toEqual(MENU_OF[group]);
  });

  it.each(Object.keys(SECTIONS_OF))('BPA145_dashboardSectionsOf_%s', (group) => {
    expect(sectionsFor([group])).toEqual(SECTIONS_OF[group]);
  });

  // A menu item hidden by the design: its address shows the access-denied page, not a blank page and not the page. The Work Packs list is the one that was open by URL for every persona.
  it.each(Object.keys(MENU_OF))('BPA145_aHiddenPageOpenedByUrlShowsTheAccessDeniedPage_%s', async (group) => {
    for (const [label, path] of Object.entries(PAGE_OF)) {
      if (MENU_OF[group].includes(label)) continue;
      open(group, path);
      expect(await screen.findByRole('heading', { name: DENIED }), `${group} ${path}`).toBeInTheDocument();
      cleanup();
    }
  });

  // And the other way round: a page the menu shows is never refused.
  it.each(Object.keys(MENU_OF))('BPA145_aShownPageIsNotRefused_%s', async (group) => {
    for (const [label, path] of Object.entries(PAGE_OF)) {
      if (!MENU_OF[group].includes(label)) continue;
      open(group, path);
      await sidebar();
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(screen.queryByRole('heading', { name: DENIED }), `${group} ${path}`).not.toBeInTheDocument();
      cleanup();
    }
  });

  // The Work Pack detail stays open by URL: tasks, chat and dashboard links lead to it, and the backend limits it to the user's projects.
  it.each(['supervisor', 'timekeeper', 'production-supervisor', 'cost-controller'])(
    'BPA145_aWorkPackDetailStaysOpenByUrl_%s',
    async (group) => {
      open(group, '/workpacks/WP-000001');
      await sidebar();
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(screen.queryByRole('heading', { name: DENIED })).not.toBeInTheDocument();
    },
  );

  // QA of BPA-145: the trail of a Work Pack detail must not link to the Work Packs list for a persona whose menu hides it (the link would land on the access-denied page).
  it.each(['supervisor', 'timekeeper', 'production-supervisor', 'cost-controller'])(
    'BPA145_theWorkPackTrailHasNoDeadLinkToTheList_%s',
    async (group) => {
      open(group, '/workpacks/WP-000001');
      const trail = await screen.findByRole('navigation', { name: 'Breadcrumb' });
      await waitFor(() => expect(within(trail).getByText('Work Packs')).toBeInTheDocument());
      expect(within(trail).queryByRole('link', { name: 'Work Packs' })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Back to Work Packs' })).not.toBeInTheDocument();
    },
  );

  it('BPA145_theWorkPackTrailLinksToTheListForAPersonaThatHasWorkPacks', async () => {
    open('production-planner', '/workpacks/WP-000001');
    const trail = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(await within(trail).findByRole('link', { name: 'Work Packs' })).toHaveAttribute('href', '/workpacks');
  });
});
