import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-142 (S4 of BPA-138; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-142.md): the Time sheets block reads GET /api/v1/me/dashboard/time-sheets from the backend, so it loses the
// "Demo data" chip, a failed read shows "Try again", a row with no Yard Supervisor is still listed, the status filter offers the contract's statuses, and the request carries the range and the
// projects with no X-Persona header. The fetch is stubbed.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const ROWS = [
  {
    id: 'a1b2c3d4-0000-4000-8000-000000000001',
    workpackNumber: 'WP-900001',
    workDate: '2026-11-16',
    hours: 8,
    phase: 'Cutting',
    status: 'With Production Supervisor',
    yardSupervisor: 'S1',
  },
  {
    id: 'a1b2c3d4-0000-4000-8000-000000000002',
    workpackNumber: 'WP-900002',
    workDate: '2026-11-17',
    hours: 6,
    phase: 'Welding',
    status: 'Draft',
    yardSupervisor: 'S2',
  },
  {
    id: 'a1b2c3d4-0000-4000-8000-000000000003',
    workpackNumber: 'WP-900003',
    workDate: '2026-11-18',
    hours: 4,
    phase: 'Cutting',
    status: 'Approved',
  },
];

type Seen = { path: string; query: URLSearchParams; persona: string | null };

function open(failing = false) {
  const seen: Seen[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const path = url.pathname;
      seen.push({ path, query: url.searchParams, persona: input.headers.get('X-Persona') });
      if (path === '/api/v1/me') return json(200, { username: 'timekeeper', groups: ['timekeeper'] });
      if (path === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (path === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (path === '/api/v1/me/dashboard/time-sheets') {
        return failing
          ? json(500, { detail: 'boom' })
          : json(200, { from: '2026-11-13', to: '2026-11-19', yardSupervisors: ['S1', 'S2'], rows: ROWS });
      }
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/timesheets');
  render(<App />);
  return seen;
}

describe('BPA-142 live Time sheets block', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA142_noDemoChipOnTheTimeSheetsBlock', async () => {
    open();
    const block = await screen.findByRole('region', { name: 'Time sheets' });
    expect(await within(block).findByText('WP-900001')).toBeInTheDocument();
    expect(within(block).queryByText('Demo data')).not.toBeInTheDocument();
  });

  it('BPA142_anErrorShowsTryAgain', async () => {
    open(true);
    expect(
      await within(await screen.findByRole('region', { name: 'Time sheets' })).findByRole('button', { name: /Try again/ }),
    ).toBeInTheDocument();
  });

  it('BPA142_aRowWithNoYardSupervisorIsListed', async () => {
    open();
    const block = await screen.findByRole('region', { name: 'Time sheets' });

    const row = (await within(block).findByText('WP-900003')).closest('tr') as HTMLElement;
    expect(within(row).getByText('–')).toBeInTheDocument();
    expect(within(row).getByText('Approved')).toBeInTheDocument();
  });

  it('BPA142_theStatusFilterOffersTheContractStatuses', async () => {
    open();
    const block = await screen.findByRole('region', { name: 'Time sheets' });
    await within(block).findByText('WP-900001');
    await userEvent.setup().click(within(block).getByRole('button', { name: /Filter/ }));

    expect(await screen.findByRole('checkbox', { name: /^Draft/ })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /^Rejected/ })).not.toBeInTheDocument();
  });

  it('BPA142_theYardFilterListsOnlyThatYardsLines', async () => {
    open();
    const user = userEvent.setup();
    const block = await screen.findByRole('region', { name: 'Time sheets' });
    await within(block).findByText('WP-900001');

    await user.click(within(block).getByRole('button', { name: /Filter/ }));
    await user.click(await screen.findByRole('checkbox', { name: /^S1/ }));

    expect(within(block).getByText('WP-900001')).toBeInTheDocument();
    expect(within(block).queryByText('WP-900002')).not.toBeInTheDocument();
    expect(within(block).queryByText('WP-900003')).not.toBeInTheDocument(); // no supervisor: not in S1's yard
  });

  it('BPA142_theRequestCarriesTheRangeAndTheProjects', async () => {
    const seen = open();
    const block = await screen.findByRole('region', { name: 'Time sheets' });
    await within(block).findByText('WP-900001');

    await waitFor(() => expect(seen.some((s) => s.path === '/api/v1/me/dashboard/time-sheets')).toBe(true));
    const reads = seen.filter((s) => s.path === '/api/v1/me/dashboard/time-sheets');
    for (const r of reads) {
      expect(r.query.get('from')).toBe('2026-11-13');
      expect(r.query.get('to')).toBe('2026-11-19');
      expect(r.query.getAll('project')).toEqual(['PRJ-139', 'PRJ-140']);
      expect(r.persona).toBeNull();
    }
  });
});
