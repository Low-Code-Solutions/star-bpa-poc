import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-118 checkpoint 3 (plan BPA-118; docs/ui-prototype/02-Leadership-dashboard.html, the Production Time Sheet screen): leadership opens Time sheets, reads no task, and sees the heatmap of time
// sheets by status for each Project, Facility Type or Yard Supervisor. A line has no project: it takes the project of its Work Pack, and the Facility Type that of the project. ASSUMPTION: all of it.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const SHEETS = {
  from: '2026-11-13',
  to: '2026-11-19',
  yardSupervisors: ['Yard A', 'Yard B'],
  rows: [
    {
      id: '1',
      workpackNumber: 'WP-000001',
      yardSupervisor: 'Yard A',
      projectRef: 'PRJ-139',
      workDate: '2026-11-16',
      hours: 8,
      status: 'Returned',
      returnedBy: 'ProductionSupervisor',
      returnReason: 'Wrong phase booked',
      phase: 'Cutting',
    },
    {
      id: '2',
      workpackNumber: 'WP-000001',
      yardSupervisor: 'Yard A',
      projectRef: 'PRJ-139',
      workDate: '2026-11-16',
      hours: 8,
      status: 'Approved',
      phase: 'Cutting',
    },
    {
      id: '3',
      workpackNumber: 'WP-000002',
      projectRef: 'PRJ-140',
      workDate: '2026-11-17',
      hours: 8,
      status: 'With Timekeeper',
      phase: 'Welding',
    },
  ],
};
const PACKS = {
  from: '2026-11-13',
  to: '2026-11-19',
  rows: [
    {
      workpackNumber: 'WP-000001',
      projectRef: 'PRJ-139',
      phases: ['Cutting'],
      estimatedHours: 100,
      earnedHours: 10,
      actualHours: 16,
    },
    {
      workpackNumber: 'WP-000002',
      projectRef: 'PRJ-140',
      phases: ['Welding'],
      estimatedHours: 100,
      earnedHours: 10,
      actualHours: 8,
    },
  ],
};
const PROJECTS = {
  rows: [
    { projectRef: 'PRJ-139', name: 'A', stage: 'In Progress', health: 'On track', facilityType: 'Module', live: true },
    { projectRef: 'PRJ-140', name: 'B', stage: 'Planned', health: 'Not started', live: false },
  ],
};

let paths: string[] = [];

function open() {
  paths = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      paths.push(p);
      if (p === '/api/v1/me') return json(200, { username: 'leadership', groups: ['leadership'] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/api/v1/tasks')
        return json(403, { status: 403, title: 'Forbidden', detail: 'Your groups do not allow this call' });
      if (p === '/api/v1/me/dashboard/time-sheets') return json(200, SHEETS);
      if (p === '/api/v1/me/dashboard/work-pack-hours') return json(200, PACKS);
      if (p === '/api/v1/me/dashboard/projects') return json(200, PROJECTS);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/timesheets');
  render(<App />);
}

const countsOf = (table: HTMLElement, label: string) =>
  within(within(table).getByText(label).closest('tr') as HTMLElement)
    .getAllByRole('cell')
    .map((c) => c.textContent);

describe('BPA-118 Leadership Production Time Sheet heatmap', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA118_leadershipOpensTimeSheetsAndReadsNoTask', async () => {
    open();

    expect(await screen.findByRole('heading', { level: 1, name: 'Time sheets' })).toBeInTheDocument();
    await screen.findByRole('table', { name: 'Production Time Sheet heatmap' });
    expect(screen.queryByText("You don't have access to this page")).not.toBeInTheDocument();
    expect(paths).not.toContain('/api/v1/tasks');
  });

  // Changed on purpose (BPA-148, Leadership Time sheets as the prototype): Rows and Unit are selects and a toggle, not tabs; an empty cell shows a dash.
  it('BPA118_theHeatmapCountsTimeSheetsByStatusForEachYardSupervisor', async () => {
    open();
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Rows' }), 'Yard Supervisor');
    await user.click(screen.getByRole('button', { name: 'Time sheets' }));
    const table = await screen.findByRole('table', { name: 'Production Time Sheet heatmap' });

    expect(countsOf(table, 'Yard A')).toEqual(['—', '—', '—', '—', '1', '1']); // Draft, With Timekeeper, With Production Supervisor, With PPC Team, Returned, Approved
    expect(countsOf(table, 'No supervisor')).toEqual(['—', '1', '—', '—', '—', '—']);
  });

  it('BPA118_theHeatmapRegroupsByProjectAndByFacilityType', async () => {
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Time sheets' }));
    const table = await screen.findByRole('table', { name: 'Production Time Sheet heatmap' });

    expect(countsOf(table, 'PRJ-139')).toEqual(['—', '—', '—', '—', '1', '1']);
    expect(countsOf(table, 'PRJ-140')).toEqual(['—', '1', '—', '—', '—', '—']);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rows' }), 'Facility Type');
    const byType = screen.getByRole('table', { name: 'Production Time Sheet heatmap' });
    expect(countsOf(byType, 'Module')).toEqual(['—', '—', '—', '—', '1', '1']);
    expect(countsOf(byType, 'Not set')).toEqual(['—', '1', '—', '—', '—', '—']); // PRJ-140 has no Facility Type
  });

  it('BPA148_theTimeSheetsTableNamesWhoReturnedASheetAndWhy', async () => {
    open();
    const table = await screen.findByRole('table', { name: 'Time sheets' });

    expect(within(table).getByText('Production Supervisor · Wrong phase booked')).toBeInTheDocument();
    expect(within(table).getAllByText('W47')).toHaveLength(3);
  });
});
