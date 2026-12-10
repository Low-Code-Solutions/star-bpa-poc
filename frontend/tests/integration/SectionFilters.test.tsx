import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-130: a section filter pill (docs/ui-prototype/02-Leadership-dashboard.html and 03-Personas-all.html; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-130.md). Jira's user
// names are the prototype's; the portal's personas are the Camunda groups (C8). The Yard Supervisor has no source in the POC: its values come from the WireMock time-sheets read (a fetch
// stub here), labelled "Demo data". Filter state is client-side only.
const YARD_SUPERVISORS = Array.from({ length: 12 }, (_, i) => `Yard Supervisor ${String(i + 1).padStart(3, '0')}`);

const TIME_SHEETS = [
  {
    id: 'TS-7701',
    workpackNumber: 'WP-000002',
    yardSupervisor: 'Yard Supervisor 001',
    workDate: '2026-11-16',
    hours: 8,
    status: 'With Timekeeper',
    phase: 'Welding',
  },
  {
    id: 'TS-7702',
    workpackNumber: 'WP-000002',
    yardSupervisor: 'Yard Supervisor 001',
    workDate: '2026-11-17',
    hours: 6,
    status: 'With Timekeeper',
    phase: 'Cutting',
  },
  {
    id: 'TS-7703',
    workpackNumber: 'WP-000003',
    yardSupervisor: 'Yard Supervisor 002',
    workDate: '2026-11-17',
    hours: 8,
    status: 'Approved',
    phase: 'Welding',
  },
];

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
  approvedPct: 40,
  approvedWeekEnding: null,
  earnedManhours: null,
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function open(group: string, path = '/') {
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
        return json(200, [{ projectRef: 'PRJ-139' }]);
      }
      if (p === '/api/v1/workpacks') {
        const status = url.searchParams.get('status');
        const rows = [ROW('WP-000002', 'In Progress'), ROW('WP-000003', 'Completed')];
        return json(
          200,
          rows.filter((r) => !status || r.status === status),
        );
      }
      if (p === '/api/v1/me/dashboard/time-sheets') {
        return json(200, { from: '2026-11-13', to: '2026-11-19', yardSupervisors: YARD_SUPERVISORS, rows: TIME_SHEETS });
      }
      if (p === '/api/v1/me/dashboard/man-hours') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workpacks: 2,
          estimatedHours: 3000,
          earnedHours: 1200,
          actualHours: 1300,
          phases: [
            { phase: 'Cutting', estimatedHours: 800, earnedHours: 400, actualHours: 420 },
            { phase: 'Welding', estimatedHours: 1200, earnedHours: 500, actualHours: 560 },
          ],
        });
      }
      if (p === '/api/v1/me/dashboard/manpower') {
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
      if (p === '/api/v1/me/dashboard/work') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          statuses: [],
          tasksPending: [{ type: 'Work Packs in progress', value: 2, unit: 'count' }],
        });
      }
      if (p === '/api/v1/me/dashboard/work-pack-hours' || p === '/api/v1/me/dashboard/workers') {
        return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] }); // BPA-148: the Man-hours and Manpower pages also read their tables
      }
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

const region = (name: string) => screen.findByRole('region', { name });
const pill = (r: HTMLElement) => within(r).getByRole('button', { name: /^Filter/ });
const dialog = () => screen.getByRole('dialog', { name: 'Section filters' });
const tile = (r: HTMLElement, name: string) => within(r).getByRole('group', { name });

describe('BPA-130 section filters', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA130_yardSupervisorFilterIsVisible', async () => {
    open('timekeeper', '/timesheets');
    const user = userEvent.setup();
    const sheets = await region('Time sheets');

    await user.click(pill(sheets));

    const groups = within(dialog()).getAllByRole('group');
    expect(groups[0]).toHaveAccessibleName('Yard Supervisor'); // first
    expect(within(groups[0]).getByRole('button', { name: /Yard Supervisor/, expanded: true })).toBeInTheDocument(); // expanded
    expect(within(groups[0]).getByRole('searchbox')).toBeInTheDocument(); // with a search box
    expect(within(groups[0]).getByRole('checkbox', { name: /Yard Supervisor 001 2/ })).toBeInTheDocument(); // and counts
    expect(within(groups[0]).getByRole('checkbox', { name: /Yard Supervisor 004 0/ })).toBeInTheDocument();
  });

  it('BPA130_filterOneSectionOnly', async () => {
    open('ppc-team', '/man-hours'); // BPA-148 (Ahsan, 10 Dec 2026): the man-hours sections are on the Man-hours page, not the Dashboard
    const user = userEvent.setup();
    const mh = await region('Man-hours and progress');
    await within(mh).findByRole('group', { name: 'Estimated' });

    await user.click(pill(mh));
    await user.click(within(dialog()).getByRole('checkbox', { name: /Welding/ }));

    expect(pill(mh)).toHaveAccessibleName('Filter (1)');
    expect(within(tile(mh, 'Estimated')).getByText('1,200 h')).toBeInTheDocument();
    // BPA-140 (changed from 500 h): no source splits the earned hours by phase
    expect(within(tile(mh, 'Earned (locked)')).getByText('–')).toBeInTheDocument();
    expect(within(tile(mh, 'Earned (locked)')).getByText('Not split by phase')).toBeInTheDocument();
    expect(within(tile(mh, 'Actual (approved)')).getByText('560 h')).toBeInTheDocument();
    const byPhase = await region('Man-hours by phase');
    expect(within(byPhase).getByText('Welding')).toBeInTheDocument();
    expect(within(byPhase).queryByText('Cutting')).not.toBeInTheDocument();
  });

  it('BPA130_clear', async () => {
    open('ppc-team', '/man-hours');
    const user = userEvent.setup();
    const mh = await region('Man-hours and progress');
    await within(mh).findByRole('group', { name: 'Estimated' });
    await user.click(pill(mh));
    await user.click(within(dialog()).getByRole('checkbox', { name: /Welding/ }));
    expect(pill(mh)).toHaveAccessibleName('Filter (1)');

    await user.click(within(dialog()).getByRole('button', { name: 'Clear' }));

    expect(pill(mh)).toHaveAccessibleName('Filter');
    expect(within(tile(mh, 'Estimated')).getByText('3,000 h')).toBeInTheDocument();
    expect(within(await region('Man-hours by phase')).getByText('Cutting')).toBeInTheDocument();
  });

  it('BPA130_noMatch', async () => {
    open('timekeeper', '/timesheets');
    const user = userEvent.setup();
    const sheets = await region('Time sheets');

    await user.click(pill(sheets));
    await user.click(within(dialog()).getByRole('checkbox', { name: /Yard Supervisor 004/ }));

    // the persona list text of the template (C18), not the Leadership "No rows match"
    expect(
      await within(sheets).findByText('Nothing matches your search or filters. Clear filters or widen the date range.'),
    ).toBeInTheDocument();
    expect(within(sheets).queryByText('TS-7701')).not.toBeInTheDocument();
    expect(within(sheets).queryByText(/No rows match/)).not.toBeInTheDocument();
    expect(
      within(sheets).getByRole('button', { name: 'Remove filter Yard Supervisor: Yard Supervisor 004' }),
    ).toBeInTheDocument();
  });

  // Extras (plan section 7).
  it('BPA130_filterCountCountsEverySelectedValueOfTheSection', async () => {
    open('timekeeper', '/timesheets');
    const user = userEvent.setup();
    const sheets = await region('Time sheets');
    await within(sheets).findByText('TS-7701');

    await user.click(pill(sheets));
    await user.click(within(dialog()).getByRole('checkbox', { name: /Yard Supervisor 001/ }));
    await user.click(within(dialog()).getByRole('checkbox', { name: /Welding/ }));

    expect(pill(sheets)).toHaveAccessibleName('Filter (2)');
    expect(within(sheets).getByText('TS-7701')).toBeInTheDocument(); // Yard Supervisor 001 and Welding
    expect(within(sheets).queryByText('TS-7702')).not.toBeInTheDocument(); // Cutting
    expect(within(sheets).queryByText('TS-7703')).not.toBeInTheDocument(); // another Yard Supervisor
  });

  it('BPA130_keyboardPath', async () => {
    open('timekeeper', '/timesheets');
    const user = userEvent.setup();
    const sheets = await region('Time sheets');
    const button = pill(sheets);

    button.focus();
    await user.keyboard('{Enter}');
    expect(dialog()).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');

    const box = within(dialog()).getByRole('checkbox', { name: /Yard Supervisor 001/ });
    box.focus();
    await user.keyboard(' ');
    expect(box).toBeChecked();
    expect(button).toHaveAccessibleName('Filter (1)');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Section filters' })).not.toBeInTheDocument();
    expect(button).toHaveFocus(); // focus returns to the pill
  });

  it('BPA130_theSearchBoxNarrowsTheValuesOfAGroup', async () => {
    open('timekeeper', '/timesheets');
    const user = userEvent.setup();
    const sheets = await region('Time sheets');
    await user.click(pill(sheets));

    await user.type(within(dialog()).getByRole('searchbox'), '011');

    expect(within(dialog()).getByRole('checkbox', { name: /Yard Supervisor 011/ })).toBeInTheDocument();
    expect(within(dialog()).queryByRole('checkbox', { name: /Yard Supervisor 001/ })).not.toBeInTheDocument();
  });

  it('BPA130_workPackStatusNarrowsTheBarsFromRealDataAndOffersClearAllFilters', async () => {
    open('ppc-team');
    const user = userEvent.setup();
    const projects = await region('Projects & Work Packs');
    await within(projects).findByRole('button', { name: /Open Work Packs for PRJ-139/ });
    expect(within(projects).queryByText('Demo data')).not.toBeInTheDocument(); // real data: no label

    await user.click(pill(projects));
    await user.click(within(dialog()).getByRole('checkbox', { name: /^Draft/ })); // no Draft Work Pack in the data

    expect(await within(projects).findByText('No data for this selection')).toBeInTheDocument();
    await user.click(within(projects).getByRole('button', { name: 'Clear all filters' }));
    expect(await within(projects).findByRole('button', { name: /Open Work Packs for PRJ-139/ })).toBeInTheDocument();
    expect(pill(projects)).toHaveAccessibleName('Filter');
  });

  it('BPA130_manpowerPositionFilterRecomputesItsTiles', async () => {
    open('ppc-team', '/manpower');
    const user = userEvent.setup();
    const manpower = await region('Manpower');
    await within(manpower).findByRole('group', { name: 'Workers with hours' });

    await user.click(pill(manpower));
    await user.click(within(dialog()).getByRole('checkbox', { name: /Welder/ }));

    expect(within(tile(manpower, 'Workers with hours')).getByText('9')).toBeInTheDocument(); // 6 Direct Hire and 3 Rental
    expect(within(tile(manpower, 'Direct Hire')).getByText('6')).toBeInTheDocument();
    expect(within(tile(manpower, 'Rental')).getByText('3')).toBeInTheDocument();
  });

  it('BPA130_theFilterSurvivesNavigatingAwayAndBack', async () => {
    open('ppc-team', '/man-hours');
    const user = userEvent.setup();
    const mh = await region('Man-hours and progress');
    await within(mh).findByRole('group', { name: 'Estimated' });
    await user.click(pill(mh));
    await user.click(within(dialog()).getByRole('checkbox', { name: /Welding/ }));

    await user.click(screen.getByRole('link', { name: 'Work Packs' }));
    await waitFor(() => expect(window.location.pathname).toBe('/workpacks'));
    await user.click(screen.getAllByRole('link', { name: 'Man-hours' })[0]);

    expect(pill(await region('Man-hours and progress'))).toHaveAccessibleName('Filter (1)');
  });

  it('BPA130_theTimeSheetsBlockSaysNoDemoData', async () => {
    // BPA-142 (changed from "says Demo data", approved in plan BPA-142 section 0): the Time sheets block is read from the backend now
    open('timekeeper', '/timesheets');

    const sheets = await region('Time sheets');
    expect(await within(sheets).findByRole('table')).toBeInTheDocument();
    expect(within(sheets).queryByText('Demo data')).not.toBeInTheDocument();
  });
});
