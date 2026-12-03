import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-146 CP1 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-146.md, rows A1 to A30): the Work Packs list and its toolbar match docs/ui-prototype: subtitle count, tool pills per persona,
// the Projects picker, "Search Work Packs", the Filter pill, an eye action per row, a pager of ten, the empty states. Approved Differs (Ahsan, 3 Dec 2026): no top-bar search or Export (Q22), no
// date range, as-of line or "Week 47 open" on lists. The stories' columns stay (C-K). ASSUMPTIONs (Khitaba's defaults): the subtitle counts every Work Pack the user can read; the Workpack Owner sees
// no Draft rows (the prototype).
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const row = (n: number, status: string, project = 'PRJ-139', activity = 'A-2201') => ({
  workpackNumber: `WP-${String(n).padStart(6, '0')}`,
  status,
  projectRef: project,
  activityRef: activity,
  drawingRef: 'DWG-118',
  departmentRef: 'Fabrication',
  assignmentState: status === 'In Progress' ? 'Assigned' : null,
  plannedStartDate: status === 'Draft' ? null : '2026-11-10',
  plannedEndDate: status === 'Draft' ? null : '2026-11-20',
  approvedPct: null,
  earnedManhours: null,
  approvedWeekEnding: null,
});

const FOUR = [
  row(1, 'Draft'),
  row(2, 'Released'),
  row(3, 'In Progress', 'PRJ-140', 'A-2206'),
  row(4, 'Completed', 'PRJ-140', 'A-2206'),
];

let posts: { path: string; body: unknown }[] = [];

function open(group: string, rows = FOUR, route = '/workpacks') {
  posts = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const p = url.pathname;
      if (input.method === 'POST') {
        posts.push({
          path: p,
          body: await input
            .clone()
            .json()
            .catch(() => null),
        });
        return json(200, {});
      }
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/api/v1/workpacks') return json(200, rows);
      if (p === '/api/v1/tasks') return json(200, []);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', route);
  render(<App />);
  return { user: userEvent.setup() };
}

const numbers = () =>
  within(screen.getByRole('table', { name: 'Work Packs' }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0].textContent);

const many = (n: number) => Array.from({ length: n }, (_, i) => row(i + 1, i % 2 ? 'Released' : 'Draft'));

describe('BPA-146 the Work Packs list matches the prototype', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA146_theSubtitleCountsTheWorkPacks', async () => {
    open('ppc-team');
    expect(await screen.findByText('Your assigned projects only · 4 Work Packs')).toBeInTheDocument();
  });

  it('BPA146_theSubtitleIsTheSameForAnEmptyList', async () => {
    open('ppc-team', []);
    expect(await screen.findByText('Your assigned projects only · 0 Work Packs')).toBeInTheDocument();
  });

  it.each([
    ['time-method-analyst', ['Create Work Pack', 'Print Work Packs']],
    ['production-planner', ['Schedule']],
    ['project-engineer', []],
    ['ppc-team', []],
    ['project-manager', []],
    ['workpack-owner', []],
  ])('BPA146_toolPillsOf_%s', async (group, pills) => {
    open(group as string);
    await screen.findByRole('table', { name: 'Work Packs' });
    const main = within(screen.getByRole('main'));
    const found = ['Create Work Pack', 'Print Work Packs', 'Schedule', 'Worker assignments'].filter(
      (label) => main.queryByRole('link', { name: label }) || main.queryByRole('button', { name: label }),
    );
    expect(found).toEqual(pills);
    for (const label of pills as string[]) {
      const el = main.queryByRole('link', { name: label }) ?? main.getByRole('button', { name: label });
      expect(el).toHaveClass('tool-pill');
    }
  });

  it('BPA146_thePrintAndSchedulePillsGoToTheirPages', async () => {
    open('time-method-analyst');
    await screen.findByRole('table', { name: 'Work Packs' });
    expect(screen.getByRole('link', { name: 'Print Work Packs' })).toHaveAttribute('href', '/workpacks/print');
    cleanup();
    open('production-planner');
    await screen.findByRole('table', { name: 'Work Packs' });
    expect(screen.getByRole('link', { name: 'Schedule' })).toHaveAttribute('href', '/workpacks/schedule');
  });

  it('BPA146_theCreatePillIsTheStartControl', async () => {
    const { user } = open('time-method-analyst');
    await screen.findByRole('table', { name: 'Work Packs' });
    expect(screen.queryByRole('button', { name: 'Start Work Pack request' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create Work Pack' }));
    await user.selectOptions(screen.getByLabelText('Project'), 'PRJ-140');
    await user.click(screen.getByRole('button', { name: 'Start Work Pack request' }));

    await waitFor(() => expect(posts.some((p) => p.path === '/api/v1/workpacks')).toBe(true));
    expect(posts.find((p) => p.path === '/api/v1/workpacks')?.body).toEqual({ projectRef: 'PRJ-140' });
    await waitFor(() => expect(window.location.pathname).toBe('/tasks'));
  });

  it('BPA146_theSearchBoxIsLabelledAndHasThePrototypePlaceholder', async () => {
    open('ppc-team');
    const search = await screen.findByPlaceholderText('Search Work Packs');
    expect(search).toHaveAttribute('type', 'search');
    expect(screen.getByRole('searchbox', { name: 'Search Work Packs' })).toBe(search);
  });

  it('BPA146_theSearchMatchesAnyCellOfTheRow', async () => {
    const { user } = open('ppc-team');
    await screen.findByRole('table', { name: 'Work Packs' });

    await user.type(screen.getByRole('searchbox', { name: 'Search Work Packs' }), 'A-2206');

    await waitFor(() => expect(numbers()).toEqual(['WP-000003', 'WP-000004']));
  });

  it('BPA146_aSearchOfOnlySpacesIsNoFilterAndAnUnknownOneSaysNotFound', async () => {
    const { user } = open('ppc-team');
    await screen.findByRole('table', { name: 'Work Packs' });
    await user.type(screen.getByRole('searchbox', { name: 'Search Work Packs' }), '   ');
    expect(numbers()).toHaveLength(4);
    await user.clear(screen.getByRole('searchbox', { name: 'Search Work Packs' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search Work Packs' }), 'WP-999999');
    expect(await screen.findByText('Work Pack not found')).toBeInTheDocument();
  });

  it('BPA146_theFilterPillOffersTheWorkPackStatusAndFiltersTheRows', async () => {
    const { user } = open('ppc-team');
    await screen.findByRole('table', { name: 'Work Packs' });

    await user.click(screen.getByRole('button', { name: /^Filter/ }));
    await user.click(await screen.findByRole('checkbox', { name: /^Draft/ }));
    await user.click(screen.getByRole('checkbox', { name: /^In Progress/ }));

    await waitFor(() => expect(numbers()).toEqual(['WP-000001', 'WP-000003']));
    expect(screen.getByRole('button', { name: 'Remove filter Work Pack status: Draft' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove filter Work Pack status: In Progress' })).toBeInTheDocument();
  });

  it('BPA146_theProjectsPickerShowsOnlyTheChosenProject', async () => {
    const { user } = open('ppc-team');
    await screen.findByRole('table', { name: 'Work Packs' });
    expect(screen.getByRole('button', { name: /^Projects:/ })).toHaveTextContent('Projects: All (2) ▾');

    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Add PRJ-139 to the selection' }));

    await waitFor(() => expect(numbers()).toEqual(['WP-000003', 'WP-000004']));
    expect(screen.getByRole('button', { name: /^Projects:/ })).toHaveTextContent('Projects: 1 of 2 ▾');
  });

  it('BPA146_deselectingEveryProjectSaysNoProjectSelected', async () => {
    const { user } = open('ppc-team');
    await screen.findByRole('table', { name: 'Work Packs' });
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.click(screen.getByRole('button', { name: 'Deselect all' }));

    expect(await screen.findByText('No project selected')).toBeInTheDocument();
    expect(screen.getByText('Select at least one project in the Projects list, or select all.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Select all projects' }));
    await waitFor(() => expect(numbers()).toHaveLength(4));
  });

  it('BPA146_eachRowHasAnEyeActionAndTheNumberIsPlainText', async () => {
    const { user } = open('ppc-team');
    const table = await screen.findByRole('table', { name: 'Work Packs' });

    const view = within(table).getByRole('link', { name: 'View WP-000003' });
    expect(view).toHaveAttribute('title', 'View');
    expect(view).toHaveClass('row-action');
    expect(view.querySelector('svg')).not.toBeNull();
    expect(within(table).queryByRole('link', { name: 'WP-000003' })).not.toBeInTheDocument();

    await user.click(view);
    expect(window.location.pathname).toBe('/workpacks/WP-000003');
  });

  it('BPA146_theListPagesTenRowsAtATime', async () => {
    const { user } = open('ppc-team', many(23));
    await screen.findByRole('table', { name: 'Work Packs' });
    expect(numbers()).toHaveLength(10);
    expect(screen.getByText('1–10 of 23')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('11–20 of 23')).toBeInTheDocument();
    expect(numbers()[0]).toBe('WP-000011');
  });

  it('BPA146_tenRowsHaveNoPagerAndElevenDo', async () => {
    open('ppc-team', many(10));
    await screen.findByRole('table', { name: 'Work Packs' });
    expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
    cleanup();
    open('ppc-team', many(11));
    await screen.findByRole('table', { name: 'Work Packs' });
    expect(screen.getByText('1–10 of 11')).toBeInTheDocument();
  });

  it('BPA146_aFilterThatLeavesNoRowShowsTheListTextAndNoDataHasClearAllFilters', async () => {
    const { user } = open('ppc-team', []);
    expect(await screen.findByRole('button', { name: 'Clear all filters' })).toBeInTheDocument();
    cleanup();
    const second = open('ppc-team');
    await screen.findByRole('table', { name: 'Work Packs' });
    await second.user.click(screen.getByRole('button', { name: /^Filter/ }));
    await second.user.click(await screen.findByRole('checkbox', { name: /^Completed/ }));
    await second.user.type(screen.getByRole('searchbox', { name: 'Search Work Packs' }), 'A-2201');
    expect(await screen.findByText('Work Pack not found')).toBeInTheDocument();
    void user;
  });

  it('BPA146_theWorkpackOwnerSeesNoDraftRows', async () => {
    // ASSUMPTION (Khitaba's default: the prototype): the Workpack Owner's list leaves the Draft Work Packs out
    open('workpack-owner');
    await screen.findByRole('table', { name: 'Work Packs' });
    await waitFor(() => expect(numbers()).toEqual(['WP-000002', 'WP-000003', 'WP-000004']));
  });
});
