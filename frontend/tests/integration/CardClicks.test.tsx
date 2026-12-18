import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-129: any user can open the next screen by clicking a card (docs/ui-prototype/03-Personas-all.html; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-129.md). Jira's user names
// ("pm.user") are the prototype's; the portal's personas are the Camunda groups (C8). The task of scenario 1 is "Book hours WP-000002": the "TS-7709" time-sheet id of the story exists in no
// data (tasks carry the Work Pack number). Which tests passed before the code (guards) is in the plan.
const TASK = {
  key: '2251799813692500',
  name: 'Book hours',
  elementId: 'UserTask_BookHours',
  processInstanceKey: '2251799813692400',
  workpackNumber: 'WP-000002',
  creationDate: '2026-11-17T06:00:00Z',
};

const ROW = (workpackNumber: string, status: string) => ({
  workpackNumber,
  activityRef: 'A-2201',
  drawingRef: 'DWG-118',
  departmentRef: 'Fabrication',
  projectRef: 'PRJ-139',
  status,
  assignmentState: null,
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  approvedPct: null,
  approvedWeekEnding: null,
  earnedManhours: null,
});
const ROWS = [ROW('WP-000002', 'In Progress'), ROW('WP-000003', 'Completed')]; // no Draft Work Pack: the Draft list is empty

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function open(group: string, route = '/') {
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
        return json(200, [{ projectRef: 'PRJ-139' }]);
      }
      if (path === '/api/v1/tasks') {
        return json(200, [TASK]);
      }
      if (path === `/api/v1/tasks/${TASK.key}`) {
        return json(200, { ...TASK, variables: {}, validationMessages: [] });
      }
      if (path === '/api/v1/workpacks') {
        const status = url.searchParams.get('status');
        return json(
          200,
          ROWS.filter((r) => !status || r.status === status),
        );
      }
      if (path === '/api/v1/me/dashboard/work') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          statuses: [
            {
              status: 'Draft',
              count: 2,
              roles: [
                { group: 'time-method-analyst', task: 'Confirm Work Pack', count: 2, unit: 'Work Packs', oldestWaitHours: 20 },
                { group: 'project-engineer', task: 'Sign off Work Pack release', count: 0, unit: 'Work Packs' },
              ],
            },
            {
              status: 'In Progress',
              count: 1,
              roles: [{ group: 'supervisor', task: 'Book daily hours', count: 1, unit: 'Work Packs' }],
            },
          ],
          tasksPending: [
            { type: 'Work Packs in progress', value: 1, unit: 'count' },
            { type: 'Hours with Timekeeper', value: 4, unit: 'count' },
            { type: 'FMS rows not read (Week 46)', value: 3, unit: 'count' },
          ],
        });
      }
      if (path.startsWith('/mock/')) {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workpacks: 1,
          estimatedHours: 100,
          workers: 1,
          directHire: 1,
          rental: 0,
        });
      }
      return json(200, []); // /me/notifications, /digital-timesheets, everything else
    }),
  );
  window.history.pushState({}, '', route);
  render(<App />);
}

const CARDS = '.task-card, .role-card, .kpi--button, .donut-row, .stacked-bar';

describe('BPA-129 click a card', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA129_taskCardOpensTheTask', async () => {
    open('supervisor');
    const user = userEvent.setup();
    const attention = await screen.findByRole('region', { name: 'Needs attention' });

    await user.click(await within(attention).findByRole('button', { name: /Book hours WP-000002/ }));

    expect(await screen.findByRole('heading', { name: 'Book daily hours' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/tasks');
  });

  it('BPA148_theNeedsAttentionCardShowsTheCountTheValueLineAndThePills', async () => {
    open('ppc-team');
    const attention = await screen.findByRole('region', { name: 'Needs attention' });
    await waitFor(() => expect(attention.querySelector('.task-card--attn')).not.toBeNull());
    const card = attention.querySelector('.task-card--attn') as HTMLElement;
    expect(within(attention).getByText('Business value:')).toBeInTheDocument();
    expect(attention.querySelector('.section-panel__count')).not.toBeNull();
    expect(within(card).getByText(/High|Waiting/, { selector: '.pill' })).toBeInTheDocument();
    expect(within(card).getByText('PPC', { selector: '.pill' })).toBeInTheDocument();
    expect(card.querySelector('.task-card__meta')?.textContent).toMatch(/^Waiting \d+ h/);
  });

  it('BPA129_waitingCardOpensTheFilteredList', async () => {
    open('project-manager');
    const user = userEvent.setup();
    const waiting = await screen.findByRole('region', { name: 'Where is work waiting?' });

    await user.click(await within(waiting).findByRole('tab', { name: /Draft/ }));
    await user.click(within(waiting).getByRole('button', { name: /Time & Method Analyst.*Confirm Work Pack/ }));

    await waitFor(() => expect(window.location.pathname).toBe('/workpacks'));
    expect(await screen.findByRole('button', { name: 'Filter (1)' })).toBeInTheDocument(); // BPA-146: the Filter pill counts the status chosen
    expect(await screen.findByRole('button', { name: 'Remove filter Work Pack status: Draft' })).toBeInTheDocument();
  });

  it('BPA129_noIconButtonsInCards', async () => {
    open('ppc-team');
    await screen.findByRole('region', { name: 'Where is work waiting?' });
    await within(await screen.findByRole('region', { name: 'Projects & Work Packs' })).findByRole('button', {
      name: /Open Work Packs for/,
    });

    const cards = Array.from(document.querySelectorAll(CARDS));
    expect(cards.length).toBeGreaterThan(4);
    for (const c of cards) {
      if (c.classList.contains('task-card--attn')) {
        // changed on purpose (BPA-148, 17 Dec 2026): the Needs attention card of the prototype carries a clock; it is a picture only, never a button of its own
        expect(c.querySelector('button, a, img, [role="img"]')).toBeNull();
        c.querySelectorAll('svg').forEach((i) => expect(i).toHaveAttribute('aria-hidden', 'true'));
      } else {
        expect(c.querySelector('svg, img, [role="img"]')).toBeNull();
      }
    }

    cleanup();
    open('ppc-team', '/tasks-pending'); // BPA-148: the Tasks pending cards are on their own page
    await within(await screen.findByRole('region', { name: 'Tasks pending' })).findByRole('button', {
      name: /Work Packs in progress/,
    });
    for (const c of Array.from(document.querySelectorAll(CARDS))) {
      expect(c.querySelector('svg, img, [role="img"]')).toBeNull();
    }
  });

  it('BPA148_theTasksPendingPageHasOneHeadingAndTheDashboardHasNone', async () => {
    open('ppc-team', '/tasks-pending');
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks pending' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1, name: 'Tasks pending' })).toHaveLength(1); // the section's own heading is visually hidden, as on the Manpower page
    await within(await screen.findByRole('region', { name: 'Tasks pending' })).findByRole('button', {
      name: /Work Packs in progress/,
    });

    cleanup();
    open('ppc-team');
    await screen.findByRole('region', { name: 'Where is work waiting?' });
    expect(screen.queryByRole('region', { name: 'Tasks pending' })).not.toBeInTheDocument();
  });

  it('BPA129_keyboard', async () => {
    open('supervisor');
    const user = userEvent.setup();
    const attention = await screen.findByRole('region', { name: 'Needs attention' });
    const card = await within(attention).findByRole('button', { name: /Book hours WP-000002/ });
    await waitFor(() => expect(document.querySelectorAll(CARDS).length).toBeGreaterThan(1));

    // every card is a real button in the tab order, not a clickable div
    for (const c of Array.from(document.querySelectorAll(CARDS))) {
      expect(c.tagName).toBe('BUTTON');
      expect(c).not.toHaveAttribute('tabindex', '-1');
    }
    card.focus();
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: 'Book daily hours' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/tasks');
  });

  it('BPA129_cardWithNothingBehindIt', async () => {
    open('project-manager');
    const user = userEvent.setup();
    const waiting = await screen.findByRole('region', { name: 'Where is work waiting?' });

    await user.click(await within(waiting).findByRole('tab', { name: /Draft/ }));
    const empty = within(waiting).getByRole('button', { name: /Project Engineer.*Sign off Work Pack release/ });
    expect(within(empty).getByText('0')).toBeInTheDocument();
    await user.click(empty);

    // the list opens with the chip "Draft" and the persona list text (C18), so the filter can be cleared
    expect(await screen.findByRole('button', { name: 'Remove filter Work Pack status: Draft' })).toBeInTheDocument();
    expect(
      await screen.findByText('Nothing matches your search or filters. Clear filters or widen the date range.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Work Packs' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove filter Work Pack status: Draft' }));

    expect(await screen.findByText('WP-000002')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove filter/ })).not.toBeInTheDocument();
  });

  // Extras (plan section 5): the Tasks pending rows and the project bars open the screen that matches what they count.
  it('BPA129_tasksPendingRowsOpenTheScreenThatMatchesWhatTheyCount', async () => {
    open('ppc-team', '/tasks-pending'); // BPA-148: Tasks pending is its own page
    const user = userEvent.setup();
    const tasks = await screen.findByRole('region', { name: 'Tasks pending' });

    await user.click(await within(tasks).findByRole('button', { name: /Work Packs in progress/ }));

    await waitFor(() => expect(window.location.pathname).toBe('/workpacks'));
    expect(await screen.findByRole('button', { name: 'Filter (1)' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Remove filter Work Pack status: In Progress' })).toBeInTheDocument();
  });

  it('BPA129_aTimeSheetRowOpensTimeSheetsAndAnotherRowMyTasks', async () => {
    open('ppc-team', '/tasks-pending'); // BPA-148: Tasks pending is its own page
    const user = userEvent.setup();
    const tasks = await screen.findByRole('region', { name: 'Tasks pending' });
    await user.click(await within(tasks).findByRole('button', { name: /Hours with Timekeeper/ }));
    await waitFor(() => expect(window.location.pathname).toBe('/timesheets'));

    cleanup();
    open('ppc-team', '/tasks-pending');
    const again = await screen.findByRole('region', { name: 'Tasks pending' });
    await user.click(await within(again).findByRole('button', { name: /FMS rows not read/ }));
    await waitFor(() => expect(window.location.pathname).toBe('/tasks'));
  });

  it('BPA129_aProjectBarOpensTheListWithTheProjectChip', async () => {
    open('ppc-team');
    const user = userEvent.setup();
    const projects = await screen.findByRole('region', { name: 'Projects & Work Packs' });

    await user.click(await within(projects).findByRole('button', { name: 'Open Work Packs for PRJ-139' }));

    expect(await screen.findByRole('button', { name: 'Remove filter Project: PRJ-139' })).toBeInTheDocument();
  });

  // Review fix (qa-reviewer, 30 Nov): a search of only spaces is no filter, so it draws no chip.
  it('BPA129_aBlankSearchDrawsNoChip', async () => {
    open('ppc-team');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'Work Packs' }));
    const search = await screen.findByRole('searchbox', { name: 'Search Work Packs' });

    await user.type(search, '   ');

    expect(screen.queryByRole('button', { name: /Remove filter Search/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
  });
});
