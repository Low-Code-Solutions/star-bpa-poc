import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-148: with 123 projects the Time sheets table is paged (10 rows a page, the shared Pager) and each row has a View icon that opens the time sheet page (BPA-148, 14 Dec 2026; it was a dialog): head with the Work Pack, project, work date and status, the Hours block of the Work Pack's lines and the Checks aside.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const LINES = Array.from({ length: 25 }, (_, i) => ({
  id: `3f0c7a52-9e1c-4d6e-8d52-${String(i).padStart(12, '0')}`,
  workpackNumber: `WP-${String(800000 + i)}`,
  yardSupervisor: 'Yard A',
  workDate: '2026-11-17',
  hours: 8,
  status: 'Draft',
  phase: 'Cutting',
}));

function open() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: 'ppc-team', groups: ['ppc-team'] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/me/dashboard/time-sheets')
        return json(200, { from: '2026-11-13', to: '2026-11-19', yardSupervisors: ['Yard A'], rows: LINES });
      if (p.startsWith('/api/v1/workpacks/WP-8'))
        return json(200, {
          summary: { workpackNumber: p.slice(-9), projectRef: 'PRJ-139', projectName: 'Deck module 001', status: 'In Progress' },
          overview: { completionDate: '2026-12-01', phases: [], materials: [] },
          workers: [
            { badgeNo: 'E10400', workerName: 'A. Rahman', role: 'Fitter', estimatedHours: 10, hoursLoadedNotRemoved: false },
          ],
          hours: {
            totalHours: 8,
            lines: [{ badgeNo: 'E10400', workDate: '2026-11-17', phase: 'Cutting', hours: 8, status: 'Draft' }],
          },
          progress: [],
        });
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/timesheets');
  render(<App />);
  return userEvent.setup();
}

describe('BPA-148 the Time sheets table is paged and each row can be viewed', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA148_theTimeSheetsTableShowsTenRowsAPageWithThePager', async () => {
    const user = open();
    const table = await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });
    expect(within(table).getAllByRole('row')).toHaveLength(11); // header + 10
    expect(screen.getByText('1–10 of 25')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('11–20 of 25')).toBeInTheDocument();
  });

  it('BPA148_viewOpensTheTimeSheetPageWithItsHoursAndChecks', async () => {
    const user = open();
    const table = await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });
    await user.click(within(table).getAllByRole('link', { name: /^View time sheet / })[0]);

    expect(await screen.findByRole('heading', { level: 1, name: /^TS-/ })).toBeInTheDocument();
    expect(await screen.findByText('WP-800024 · Deck module 001 · 17-Nov-2026 · Draft')).toBeInTheDocument();
    const hours = await screen.findByRole('table', { name: 'Hours of the time sheet' });
    expect(within(hours).getByText('A. Rahman')).toBeInTheDocument();
    expect(within(hours).getByText('Fitter')).toBeInTheDocument();
    expect(within(hours).getByText('8 h')).toBeInTheDocument();
    expect(screen.getByText('No automatic checks for this step.')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /breadcrumb/i })).toHaveTextContent('Time sheets');
  });
});
