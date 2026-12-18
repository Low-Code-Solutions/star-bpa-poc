import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-133: the Worker detail (docs/ui-prototype/03-Personas-all.html `wkd`, tiles of 02-Leadership-dashboard.html; U-D98; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-133.md).
// No endpoint reads a Worker, his leave or his hours by approval stage: the detail is WireMock demo data, a fetch stub here (plan section 4). Jira's names are the prototype's: the
// breadcrumb "M. Ali" is "Worker E10402" here (synthetic names only, plan Q1).
const WORKER = {
  badgeNo: 'E10402',
  name: 'Worker E10402',
  position: 'Welder',
  employeeType: 'Direct Hire',
  department: 'Fabrication',
  onLeave: false,
  hours: [
    { workpackNumber: 'WP-000002', projectRef: 'PRJ-139', phase: 'Cutting', approvedHours: 24, inApprovalHours: 8 },
    { workpackNumber: 'WP-000002', projectRef: 'PRJ-139', phase: 'Welding', approvedHours: 16, inApprovalHours: 0 },
    { workpackNumber: 'WP-000003', projectRef: 'PRJ-139', phase: 'Finishing', approvedHours: 0, inApprovalHours: 12 },
  ],
  timeSheets: [
    { id: 'TS-0001', workDate: '2026-11-17', workpackNumber: 'WP-000002', phase: 'Cutting', hours: 8, status: 'Approved' },
    { id: 'TS-0002', workDate: '2026-11-18', workpackNumber: 'WP-000002', phase: 'Welding', hours: 8, status: 'Approved' },
    {
      id: 'TS-0003',
      workDate: '2026-11-19',
      workpackNumber: 'WP-000003',
      phase: 'Finishing',
      hours: 12,
      status: 'With Timekeeper',
    },
  ],
};
const LEAVE_WORKER = { ...WORKER, badgeNo: 'E10406', name: 'Worker E10406', onLeave: true };
const EMPTY_WORKER = { ...WORKER, hours: [], timeSheets: [] };

const WORKERS_LIST = [
  {
    badgeNo: 'E10402',
    name: 'Worker E10402',
    position: 'Welder',
    employeeType: 'Direct Hire',
    workpackCount: 2,
    hours: 60,
    onLeave: false,
  },
  {
    badgeNo: 'E10406',
    name: 'Worker E10406',
    position: 'Fitter',
    employeeType: 'Rental',
    workpackCount: 1,
    hours: 8,
    onLeave: true,
  },
];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Stubs = { worker?: (badge: string) => Response };
let workerReads: URL[] = [];

function open(group: string, path: string, stubs: Stubs = {}, state?: unknown) {
  workerReads = [];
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
      if (p.startsWith('/api/v1/me/dashboard/workers/')) {
        workerReads.push(url);
        const badge = p.slice('/api/v1/me/dashboard/workers/'.length);
        if (stubs.worker) {
          return stubs.worker(badge);
        }
        return badge === 'E10406' ? json(200, LEAVE_WORKER) : json(200, { ...WORKER, badgeNo: badge, name: `Worker ${badge}` });
      }
      if (p === '/api/v1/me/dashboard/workers') {
        return json(200, { from: '2026-11-13', to: '2026-11-19', rows: WORKERS_LIST });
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
  window.history.pushState(state ? { usr: state, key: 'k', idx: 0 } : {}, '', path);
  render(<App />);
}

const trail = async () => within(await screen.findByRole('navigation', { name: 'Breadcrumb' }));

describe('BPA-133 Worker detail', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA133_openFromManpower', async () => {
    open('production-planner', '/manpower');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'View Worker E10402' }));

    const crumbs = await trail();
    expect(await screen.findByRole('heading', { name: 'Worker E10402' })).toBeInTheDocument();
    expect(crumbs.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(crumbs.getByRole('link', { name: 'Manpower' })).toBeInTheDocument();
    expect(crumbs.getByText('Worker E10402')).toHaveAttribute('aria-current', 'page');
    expect(window.location.pathname).toBe('/manpower/E10402');
  });

  it('BPA133_hoursSplit', async () => {
    open('ppc-team', '/manpower/E10402');

    const tiles = await screen.findByRole('group', { name: 'Approved hours' });
    expect(within(tiles).getByText('40 h')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Hours in approval' })).getByText('20 h')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Work Packs' })).getByText('2')).toBeInTheDocument();
    // BPA-148 (changed on purpose): the fourth tile counts the time-sheet lines; Leave moved into the Worker block
    expect(within(screen.getByRole('group', { name: 'Time-sheet lines' })).getByText('3')).toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Hours by Work Pack and phase' });
    const head = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(head.slice(0, 5)).toEqual(['Work Pack', 'Project', 'Phase', 'Approved', 'In approval']);
    const row = within(table).getByText('Welding').closest('tr') as HTMLElement;
    expect(within(row).getByText('16 h')).toBeInTheDocument();
    expect(within(row).getByText('0 h')).toBeInTheDocument();
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 3); // header and one row per Work Pack and phase
  });

  it('BPA133_workerOnLeave', async () => {
    // BPA-148 (changed on purpose): Leave is a fact of the Worker block, as in the prototype, no longer a tile
    open('ppc-team', '/manpower/E10406');
    const block = await screen.findByRole('region', { name: /Worker/ });
    expect(within(block).getByText('Leave')).toBeInTheDocument();
    expect(within(block).getByText('On approved leave today')).toBeInTheDocument();
    cleanup();
    open('ppc-team', '/manpower/E10402');
    expect(await within(await screen.findByRole('region', { name: /Worker/ })).findByText('None today')).toBeInTheDocument();
  });

  it('BPA148_theTimeSheetColumnShowsTSAndTheFirstEightCharactersOfALineId', async () => {
    const uuid = 'ebaa027a-fe15-4c75-afa2-d71182a184e4';
    open('ppc-team', '/manpower/E10402', {
      worker: () => json(200, { ...WORKER, timeSheets: [{ ...WORKER.timeSheets[0], id: uuid }] }),
    });
    const table = await screen.findByRole('table', { name: 'Time sheets' });
    expect(within(table).getByText('TS-EBAA027A')).toBeInTheDocument();
    expect(within(table).queryByText(uuid)).not.toBeInTheDocument();
  });

  it('BPA148_bothTablesOfTheWorkerPageAreInPagesOfTen', async () => {
    const hours = Array.from({ length: 12 }, (_, i) => ({
      workpackNumber: `WP-8${String(i).padStart(5, '0')}`,
      projectRef: 'PRJ-139',
      phase: 'Cutting',
      approvedHours: 8,
      inApprovalHours: 0,
    }));
    const timeSheets = Array.from({ length: 25 }, (_, i) => ({
      ...WORKER.timeSheets[0],
      id: `TS-${1000 + i}`,
    }));
    open('ppc-team', '/manpower/E10402', { worker: () => json(200, { ...WORKER, hours, timeSheets }) });
    const user = userEvent.setup();

    const sheets = await screen.findByRole('region', { name: 'Time sheets' });
    expect(within(within(sheets).getByRole('table', { name: 'Time sheets' })).getAllByRole('row')).toHaveLength(1 + 10);
    expect(within(sheets).getByText('1–10 of 25')).toBeInTheDocument();
    await user.click(within(sheets).getByRole('button', { name: 'Next page' }));
    expect(within(sheets).getByText('11–20 of 25')).toBeInTheDocument();
    expect(within(sheets).getByText('TS-1010')).toBeInTheDocument();

    const wps = screen.getByRole('region', { name: 'Hours by Work Pack and phase' });
    expect(within(within(wps).getByRole('table')).getAllByRole('row')).toHaveLength(1 + 10);
    expect(within(wps).getByText('1–10 of 12')).toBeInTheDocument();
    await user.click(within(wps).getByRole('button', { name: 'Page 2' }));
    expect(within(wps).getByText('11–12 of 12')).toBeInTheDocument();
    expect(within(within(wps).getByRole('table')).getAllByRole('row')).toHaveLength(1 + 2);
  });

  it('BPA148_theWorkerBlockShowsTheYardSupervisorAndTheHoursTableTheProjectName', async () => {
    open('ppc-team', '/manpower/E10402', {
      worker: () => json(200, { ...WORKER, yardSupervisor: 'Yard Supervisor 004' }),
    });
    const block = await screen.findByRole('region', { name: /Worker/ });
    expect(within(block).getByText('Yard Supervisor')).toBeInTheDocument();
    expect(within(block).getByText('Yard Supervisor 004')).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Hours by Work Pack and phase' });
    await waitFor(() => expect(within(table).getAllByText('Deck module 139').length).toBeGreaterThan(0));
  });

  it('BPA133_noHoursInMyProjects', async () => {
    open('ppc-team', '/manpower/E10402', { worker: () => json(200, EMPTY_WORKER) });

    const hours = await screen.findByRole('table', { name: 'Hours by Work Pack and phase' });
    expect(within(hours).getByText('No hours booked in your projects')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Time sheets' })).getByText('No time sheets')).toBeInTheDocument();
  });

  // Extras (plan section 6).
  it('BPA133_theBlocksSayDemoDataAndShowTheWorker', async () => {
    open('ppc-team', '/manpower/E10402');

    const block = await screen.findByRole('region', { name: /Worker/ });
    // BPA-141 (changed): the Worker page is read from the backend, so no block says "Demo data" any more
    expect(within(block).queryByText('Demo data')).not.toBeInTheDocument();
    for (const [label, value] of [
      ['Badge No.', 'E10402'],
      ['Name', 'Worker E10402'],
      ['Position', 'Welder'],
      ['Employee Type', 'Direct Hire'],
      ['Department', 'Fabrication'],
    ]) {
      expect(within(block).getByText(label)).toBeInTheDocument();
      expect(within(block).getByText(value)).toBeInTheDocument();
    }
    expect(within(block).queryByText('Yard Supervisor')).not.toBeInTheDocument(); // no source (plan Q4)
    expect(
      within(await screen.findByRole('region', { name: 'Hours by Work Pack and phase' })).queryByText('Demo data'),
    ).not.toBeInTheDocument();
    expect(within(await screen.findByRole('region', { name: 'Time sheets' })).queryByText('Demo data')).not.toBeInTheDocument();
  });

  it('BPA133_theTimeSheetsTableListsTheLines', async () => {
    open('ppc-team', '/manpower/E10402');

    const table = await screen.findByRole('table', { name: 'Time sheets' });
    const head = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(head.slice(0, 6)).toEqual(['Time sheet', 'Work date', 'Work Pack', 'Phase', 'Hours', 'Status']);
    const row = within(table).getByText('TS-0003').closest('tr') as HTMLElement;
    expect(within(row).getByText('With Timekeeper')).toBeInTheDocument();
    expect(within(row).getByText('12 h')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Time-sheet lines' })).getByText('3')).toBeInTheDocument(); // BPA-148 (changed on purpose): its own tile now
  });

  it('BPA133_aFailingReadShowsTryAgainAndRetries', async () => {
    let calls = 0;
    open('ppc-team', '/manpower/E10402', {
      worker: () => (++calls === 1 ? json(500, {}) : json(200, WORKER)),
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('group', { name: 'Approved hours' })).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('BPA133_anUnknownBadgeSaysWorkerNotFound', async () => {
    open('ppc-team', '/manpower/E99999', { worker: () => json(404, {}) });
    expect(await screen.findByText('Worker not found')).toBeInTheDocument();
  });

  it('BPA133_theDetailIgnoresFilters', async () => {
    open('production-planner', '/manpower/E10402');
    await screen.findByRole('group', { name: 'Approved hours' });

    expect(screen.queryByRole('button', { name: /Filter/ })).not.toBeInTheDocument();
    expect(workerReads.length).toBeGreaterThan(0);
    for (const u of workerReads) {
      expect([...u.searchParams.keys()]).toEqual([]); // no dates, no projects: the Badge No. is the path (BPA-141)
    }
  });

  it('BPA133_aPersonaWithoutManpowerIsRefused', async () => {
    open('project-engineer', '/manpower/E10402');
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
    expect(workerReads).toHaveLength(0);
  });

  it('BPA133_theTrailFollowsWhereItWasOpenedFrom', async () => {
    open('production-planner', '/manpower/E10402', {}, { from: { label: 'Projects', to: '/projects' } });

    const crumbs = await trail();
    await waitFor(() => expect(crumbs.getByRole('link', { name: 'Projects' })).toBeInTheDocument());
    expect(crumbs.queryByRole('link', { name: 'Manpower' })).not.toBeInTheDocument();
    expect(crumbs.getByText('Worker E10402')).toHaveAttribute('aria-current', 'page');
  });

  // BPA-131: a project's Workers section opens the detail with Projects › the project in the trail (the router state `from` is a list).
  it('BPA131_theTrailTakesAListFromTheProject', async () => {
    open(
      'production-planner',
      '/manpower/E10402',
      {},
      {
        from: [
          { label: 'Projects', to: '/projects' },
          { label: 'Project PRJ-139', to: '/projects/PRJ-139' },
        ],
      },
    );

    const crumbs = await trail();
    await waitFor(() => expect(crumbs.getByRole('link', { name: 'Project PRJ-139' })).toBeInTheDocument());
    expect(crumbs.getByRole('link', { name: 'Projects' })).toBeInTheDocument();
    expect(crumbs.queryByRole('link', { name: 'Manpower' })).not.toBeInTheDocument();
    expect(crumbs.getByText('Worker E10402')).toHaveAttribute('aria-current', 'page');
  });
});
