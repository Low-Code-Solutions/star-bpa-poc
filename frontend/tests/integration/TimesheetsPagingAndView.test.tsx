import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-148: with 123 projects the Time sheets table is paged (10 rows a page, the shared Pager) and each row has a View button that opens a read-only dialog with the row's fields.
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

  it('BPA148_viewOpensAReadOnlyDialogWithTheTimeSheetsFieldsAndEscapeClosesIt', async () => {
    const user = open();
    const table = await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });
    await user.click(within(table).getAllByRole('button', { name: /^View time sheet / })[0]);
    const dialog = await screen.findByRole('dialog', { name: /^Time sheet TS-/ });
    expect(within(dialog).getByText('Yard A')).toBeInTheDocument();
    expect(within(dialog).getByText('8 h')).toBeInTheDocument();
    expect(within(dialog).getByText('Draft')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /^Time sheet TS-/ })).not.toBeInTheDocument();
  });
});
