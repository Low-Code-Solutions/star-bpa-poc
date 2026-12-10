import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';

// BPA-141 (S3 of BPA-138; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-141.md): the manpower, workers and workers/{badgeNo} reads come from the backend, so their widgets lose the
// "Demo data" chip, a failed read shows "Try again", the Worker page calls the path form (not ?badgeNo=), and a Worker outside the user's projects (403) says so. The fetch is stubbed.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const WORKER = {
  badgeNo: 'E1021',
  name: 'Worker E1021',
  position: 'Welder',
  employeeType: 'Direct Hire',
  department: 'Fabrication',
  onLeave: false,
  hours: [{ workpackNumber: 'WP-900001', projectRef: 'PRJ-139', phase: 'Cutting', approvedHours: 16, inApprovalHours: 8 }],
  timeSheets: [
    { id: 'a1', workDate: '2026-11-16', workpackNumber: 'WP-900001', phase: 'Cutting', hours: 8, status: 'With Timekeeper' },
  ],
};

type Seen = { path: string; query: URLSearchParams; persona: string | null };

function open(route: string, failing: string[] = [], workerStatus = 200) {
  const seen: Seen[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const path = url.pathname;
      seen.push({ path, query: url.searchParams, persona: input.headers.get('X-Persona') });
      if (path === '/api/v1/me') return json(200, { username: 'project-manager', groups: ['project-manager'] });
      if (path === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (path === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (failing.includes(path)) return json(500, { detail: 'boom' });
      if (path === '/api/v1/me/dashboard/work') {
        return json(200, { from: '2026-11-13', to: '2026-11-19', statuses: [], tasksPending: [] });
      }
      if (path === '/api/v1/me/dashboard/man-hours') {
        return json(200, { from: '2026-11-13', to: '2026-11-19', workpacks: 0, estimatedHours: 0 });
      }
      if (path === '/api/v1/me/dashboard/manpower') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workers: 6,
          directHire: 4,
          rental: 2,
          onLeave: 1,
          positions: [{ position: 'Welder', directHire: 4, rental: 2 }],
        });
      }
      if (path === '/api/v1/me/dashboard/workers') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          rows: [
            {
              badgeNo: 'E1021',
              name: 'Worker E1021',
              position: 'Welder',
              employeeType: 'Direct Hire',
              workpackCount: 2,
              hours: 24,
              onLeave: false,
            },
          ],
        });
      }
      if (path.startsWith('/api/v1/me/dashboard/workers/')) {
        return workerStatus === 200 ? json(200, WORKER) : json(workerStatus, { detail: 'refused' });
      }
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', route);
  render(<App />);
  return seen;
}

describe('BPA-141 live manpower and Worker reads', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA141_noDemoChipOnTheThreeReads', async () => {
    open('/manpower'); // BPA-148: the Manpower widget is on its page, not the Dashboard
    const manpower = await screen.findByRole('region', { name: 'Manpower' });
    expect(await within(manpower).findByText('6')).toBeInTheDocument();
    expect(within(manpower).queryByText('Demo data')).not.toBeInTheDocument();

    cleanup();
    open('/manpower');
    const workers = await screen.findByRole('region', { name: 'Workers' });
    expect(await within(workers).findByText('Worker E1021')).toBeInTheDocument();
    expect(within(workers).queryByText('Demo data')).not.toBeInTheDocument();

    cleanup();
    open('/manpower/E1021');
    expect(await screen.findByRole('region', { name: 'Hours summary' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Demo data')).not.toBeInTheDocument());
  });

  it('BPA141_anErrorShowsTryAgain', async () => {
    open('/manpower', ['/api/v1/me/dashboard/manpower']); // BPA-148: on its page
    expect(
      await within(await screen.findByRole('region', { name: 'Manpower' })).findByRole('button', { name: /Try again/ }),
    ).toBeInTheDocument();

    cleanup();
    open('/manpower', ['/api/v1/me/dashboard/workers']);
    expect(
      await within(await screen.findByRole('region', { name: 'Workers' })).findByRole('button', { name: /Try again/ }),
    ).toBeInTheDocument();

    cleanup();
    open('/manpower/E1021', ['/api/v1/me/dashboard/workers/E1021']);
    expect(await screen.findByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });

  it('BPA141_theWorkerReadUsesThePathForm', async () => {
    const seen = open('/manpower/E1021');
    await screen.findByRole('region', { name: 'Hours summary' });

    const reads = seen.filter((s) => s.path.includes('/dashboard/worker'));
    expect(reads.map((r) => r.path)).toEqual(['/api/v1/me/dashboard/workers/E1021']);
    expect(reads[0].query.has('badgeNo')).toBe(false);
    expect(reads[0].persona).toBeNull();
  });

  it('BPA141_aWorkerOutsideMyProjectsSaysSo', async () => {
    open('/manpower/E1150', [], 403);

    expect(await screen.findByText('No Worker with this Badge No. is in your projects.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument();
  });
});
