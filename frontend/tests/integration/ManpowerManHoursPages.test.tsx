import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-136: the Man-hours and Manpower pages open with the dashboard sections, then the table (docs/ui-prototype/03-Personas-all.html, the list screens; U-D100; plan
// intent/BPA-124-portal-ui-and-navigation/plans/BPA-136.md). Jira's user names are the prototype's; the portal's personas are the Camunda groups (C8): pc.user = ppc-team,
// pl.user = production-planner, pe.user = project-engineer. No endpoint lists man-hours per Work Pack or the Workers (C20): both tables are WireMock demo data, a fetch stub here.
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';

const WORK_PACK_HOURS = [
  {
    workpackNumber: 'WP-000002',
    projectRef: 'PRJ-139',
    phases: ['Cutting', 'Welding'],
    estimatedHours: 800,
    earnedHours: 400,
    actualHours: 420,
  },
  {
    workpackNumber: 'WP-000003',
    projectRef: 'PRJ-139',
    phases: ['Finishing'],
    estimatedHours: 700,
    earnedHours: 140,
    actualHours: 130,
  },
];

const WORKERS = [
  {
    badgeNo: 'E1001',
    name: 'Worker E1001',
    position: 'Welder',
    employeeType: 'Direct Hire',
    workpackCount: 3,
    hours: 40,
    onLeave: false,
  },
  {
    badgeNo: 'E1002',
    name: 'Worker E1002',
    position: 'Fitter',
    employeeType: 'Rental',
    workpackCount: 1,
    hours: 16,
    onLeave: true,
  },
];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Stubs = { hours?: () => Response; workers?: () => Response; lockedWeek?: boolean };

function open(group: string, path: string, stubs: Stubs = {}) {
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
      if (p === '/api/v1/me/dashboard/work-pack-hours' && stubs.lockedWeek) {
        // the open week holds no approved hours; the hours to the last Locked week do
        const to = url.searchParams.get('from') === '2000-01-01';
        return json(200, {
          from: to ? '2000-01-01' : '2026-11-13',
          to: to ? '2026-11-12' : '2026-11-19',
          rows: [{ ...WORK_PACK_HOURS[0], earnedHours: 100, actualHours: to ? 120 : 0 }],
        });
      }
      if (p === '/api/v1/me/dashboard/work-pack-hours') {
        return stubs.hours ? stubs.hours() : json(200, { from: '2026-11-13', to: '2026-11-19', rows: WORK_PACK_HOURS });
      }
      if (p === '/api/v1/me/dashboard/workers') {
        return stubs.workers ? stubs.workers() : json(200, { from: '2026-11-13', to: '2026-11-19', rows: WORKERS });
      }
      if (p === '/api/v1/me/dashboard/work' && stubs.lockedWeek) {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          progress: { lastWeekEnding: '2026-11-12', estimatedHours: 1500, earnedHours: 540 },
        });
      }
      if (p === '/api/v1/me/dashboard/man-hours' && stubs.lockedWeek && url.searchParams.get('from') !== '2000-01-01') {
        // the open week of the demo clock holds no approved hours
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workpacks: 2,
          estimatedHours: 1500,
          actualHours: 0,
          phases: [
            { phase: 'Cutting', estimatedHours: 800, actualHours: 0 },
            { phase: 'Finishing', estimatedHours: 700, actualHours: 0 },
          ],
        });
      }
      if (p === '/api/v1/me/dashboard/man-hours') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workpacks: 2,
          estimatedHours: 1500,
          earnedHours: 540,
          actualHours: 550,
          phases: [
            { phase: 'Cutting', estimatedHours: 800, earnedHours: 400, actualHours: 420 },
            { phase: 'Finishing', estimatedHours: 700, earnedHours: 140, actualHours: 130 },
          ],
        });
      }
      if (p === '/api/v1/me/dashboard/manpower') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workers: 2,
          directHire: 1,
          rental: 1,
          onLeave: 1,
          positions: [
            { position: 'Welder', directHire: 1, rental: 0 },
            { position: 'Fitter', directHire: 0, rental: 1 },
          ],
        });
      }
      if (p === '/api/v1/workpacks') {
        return json(200, [{ workpackNumber: 'WP-000002', projectRef: 'PRJ-139', projectName: 'Deck module 139' }]);
      }
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

const region = (name: string) => screen.findByRole('region', { name });
const follows = (a: HTMLElement, b: HTMLElement) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('BPA-136 Manpower and Man-hours pages', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA148_theManHoursByPhaseReadsTheHoursToTheLastLockedWeekAndShowsEarned', async () => {
    open('ppc-team', '/man-hours', { lockedWeek: true });
    const phases = await region('Man-hours by phase');
    // the selected week has no approved hours, the hours to the last Locked week do: Earned and Actual are stated, with the over / under line
    expect(await within(phases).findByText('400 h earned')).toBeInTheDocument();
    expect(within(phases).getByText('Earned (locked)')).toBeInTheDocument();
    expect(within(phases).getByText('20 h over earned')).toHaveClass('phase-row__diff--over');
    expect(within(phases).getByText('10 h under earned')).toBeInTheDocument();
    expect(within(phases).queryByText('0 h actual')).not.toBeInTheDocument();
  });

  it('BPA148_theWorkPackTableReadsTheHoursToTheLastLockedWeekSoActualHasValues', async () => {
    open('ppc-team', '/man-hours', { lockedWeek: true });
    const table = await region('Work Pack hours');
    const row = (await within(table).findByText(WORK_PACK_HOURS[0].workpackNumber)).closest('tr') as HTMLElement;
    expect(within(row).getByText('120 h')).toBeInTheDocument(); // Actual, not 0 h
    expect(within(row).getByText('+20 h')).toHaveClass('diff--over');
  });

  it('BPA136_manHoursPage', async () => {
    open('ppc-team', '/man-hours');

    const progress = await region('Man-hours and progress');
    const phases = await region('Man-hours by phase');
    const hours = await region('Work Pack hours');
    const table = await within(hours).findByRole('table', { name: 'Man-hours' });

    expect(follows(progress, phases)).toBe(true);
    expect(follows(phases, hours)).toBe(true); // the sections come first, then the table
    const head = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(head.slice(0, 7)).toEqual(['Work Pack', 'Project', 'Phases', 'Estimated', 'Earned', 'Actual', 'Difference']);
    const row = within(table).getByText('WP-000002').closest('tr') as HTMLElement;
    expect(within(row).getByText('Cutting, Welding')).toBeInTheDocument();
    expect(within(row).getByText('800 h')).toBeInTheDocument();
    expect(within(table).getByText('WP-000003')).toBeInTheDocument();
  });

  it('BPA_theManHoursRowsShowTheProjectNameAndAnEyeToTheWorkPack', async () => {
    open('ppc-team', '/man-hours');
    const table = await within(await region('Work Pack hours')).findByRole('table', { name: 'Man-hours' });
    const row = (await within(table).findByText('WP-000002')).closest('tr') as HTMLElement;
    expect(await within(row).findByText('Deck module 139')).toBeInTheDocument(); // the name, not the reference
    expect(within(row).getByRole('link', { name: 'Open WP-000002' })).toHaveAttribute('href', '/workpacks/WP-000002');
    expect(row.querySelector('strong')).toBeNull(); // plain text, as the prototype
  });

  it('BPA_theWorkPackTableShowsTheNewestWorkPackFirst', async () => {
    open('ppc-team', '/man-hours');

    const table = await within(await region('Work Pack hours')).findByRole('table', { name: 'Man-hours' });

    const first = within(table).getAllByRole('row')[1];
    expect(within(first).getAllByRole('cell')[0].textContent).toBe('WP-000003'); // the read sends WP-000002 first
  });

  it('BPA136_manpowerPage', async () => {
    open('production-planner', '/manpower');

    const manpower = await region('Manpower');
    const workers = await region('Workers');
    const table = await within(workers).findByRole('table', { name: 'Manpower' });

    expect(await within(manpower).findByRole('group', { name: 'Direct Hire' })).toBeInTheDocument();
    expect(within(manpower).getByRole('group', { name: 'Rental' })).toBeInTheDocument();
    expect(follows(manpower, workers)).toBe(true); // the section comes first, then the table
    const head = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(head.slice(0, 7)).toEqual(['Badge No.', 'Worker', 'Position', 'Type', 'Work Packs', 'Hours', 'Leave']);
    expect(within(table).getByText('E1001')).toBeInTheDocument();
  });

  it('BPA136_workerRowShowsACountNotAList', async () => {
    open('production-planner', '/manpower');

    const table = await within(await region('Workers')).findByRole('table', { name: 'Manpower' });
    const row = (await within(table).findByText('E1001')).closest('tr') as HTMLElement;

    expect(within(row).getByText('3 Work Packs')).toBeInTheDocument(); // the number
    expect(row.textContent).not.toMatch(/WP-\d/); // not the Work Packs themselves
    expect(within(table).getByText('1 Work Pack')).toBeInTheDocument();
  });

  it('BPA136_notInTheRolesMenu', async () => {
    open('project-engineer', '/');

    const nav = await screen.findByRole('navigation');
    expect(within(nav).queryByRole('link', { name: 'Manpower' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Man-hours' })).not.toBeInTheDocument();
    cleanup();
    open('project-engineer', '/man-hours');
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
  });

  // Extras (plan section 6).
  it('BPA136_aPersonaWithoutTheItemIsRefused', async () => {
    open('production-team', '/man-hours');
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
    cleanup();
    open('time-method-analyst', '/manpower');
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
  });

  it('BPA136_bothTablesSayDemoData', async () => {
    // BPA-140 (changed): the Work Pack hours table is read from the backend, so it has no "Demo data" chip; the Workers table keeps it until BPA-141
    open('supervisor', '/man-hours');
    const hoursTable = await region('Work Pack hours');
    expect(await within(hoursTable).findByRole('table', { name: 'Man-hours' })).toBeInTheDocument();
    expect(within(hoursTable).queryByText('Demo data')).not.toBeInTheDocument();
    cleanup();
    open('supervisor', '/manpower');
    const workersTable = await region('Workers');
    expect(await within(workersTable).findByRole('table')).toBeInTheDocument();
    expect(within(workersTable).queryByText('Demo data')).not.toBeInTheDocument(); // BPA-141 (changed): read from the backend now
  });

  it('BPA136_theDifferenceIsActualMinusEarned', async () => {
    open('ppc-team', '/man-hours');

    const table = await within(await region('Work Pack hours')).findByRole('table', { name: 'Man-hours' });
    expect(
      within((await within(table).findByText('WP-000002')).closest('tr') as HTMLElement).getByText('+20 h'),
    ).toBeInTheDocument();
    expect(
      within((await within(table).findByText('WP-000003')).closest('tr') as HTMLElement).getByText('-10 h'),
    ).toBeInTheDocument();
  });

  it('BPA136_theSubtitleCarriesTheCount', async () => {
    open('ppc-team', '/man-hours');
    expect(await screen.findByText(/per Work Pack · 2 Work Packs/)).toBeInTheDocument();
    cleanup();
    open('production-planner', '/manpower');
    expect(await screen.findByText(/in the selected dates · 2 Workers/)).toBeInTheDocument();
  });

  it('BPA136_anEmptyReadShowsTheListText', async () => {
    open('production-planner', '/manpower', { workers: () => json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] }) });
    expect(await within(await region('Workers')).findByText(NOTHING)).toBeInTheDocument();
  });

  it('BPA136_aFailingReadShowsAnErrorInThatBlockOnly', async () => {
    open('ppc-team', '/man-hours', { hours: () => json(500, {}) });

    const hours = await region('Work Pack hours');
    expect(await within(hours).findByRole('button', { name: /Retry|Try again/ })).toBeInTheDocument();
    const progress = await region('Man-hours and progress');
    expect(await within(progress).findByRole('group', { name: 'Estimated' })).toBeInTheDocument(); // the sections still draw
  });

  it('BPA136_searchNarrowsTheTableAndABlankSearchIsNoFilter', async () => {
    open('production-planner', '/manpower');
    const user = userEvent.setup();
    const workers = await region('Workers');
    const table = await within(workers).findByRole('table', { name: 'Manpower' });
    await within(table).findByText('E1002');

    const box = within(workers).getByRole('searchbox', { name: 'Search Workers' });
    await user.type(box, '   ');
    expect(within(table).getByText('E1002')).toBeInTheDocument();
    await user.clear(box);
    await user.type(box, 'E1001');

    await waitFor(() => expect(within(table).queryByText('E1002')).not.toBeInTheDocument());
    expect(within(table).getByText('E1001')).toBeInTheDocument();
  });

  it('BPA136_aLongListIsPagedTenAtATime', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      badgeNo: `E${2000 + i}`,
      name: `Worker E${2000 + i}`,
      position: 'Welder',
      employeeType: 'Direct Hire',
      workpackCount: 1,
      hours: 8,
      onLeave: false,
    }));
    open('production-planner', '/manpower', { workers: () => json(200, { from: '2026-11-13', to: '2026-11-19', rows: many }) });
    const user = userEvent.setup();
    const workers = await region('Workers');

    expect(await within(workers).findByText('1–10 of 12')).toBeInTheDocument();
    expect(within(workers).queryByText('E2011')).not.toBeInTheDocument();
    await user.click(within(workers).getByRole('button', { name: 'Next page' }));

    expect(within(workers).getByText('11–12 of 12')).toBeInTheDocument();
    expect(within(workers).getByText('E2011')).toBeInTheDocument();
  });
});
