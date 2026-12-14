import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-148 (Ahsan, 14 Dec 2026): the Time sheets page of the approver personas as the prototype draws it (docs/ui-prototype/10-Persona-PPC-tma.html "Time sheets"): the subtitle names the persona's own step,
// "Data as of … · Week n open", the date range and a download at the right, the Projects picker, "Search time sheets" beside Filter, the line "Week n is open · Week n-1 is cut off · <Month> hours lock on …",
// and a Work Pack cell with the project name.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const LINES = [
  {
    id: 'TS-7702',
    workpackNumber: 'WP-001204',
    yardSupervisor: 'Yard Supervisor 003',
    workDate: '2026-11-19',
    hours: 35,
    status: 'With PPC Team',
    phase: 'Cutting',
  },
  {
    id: 'TS-7700',
    workpackNumber: 'WP-001201',
    yardSupervisor: 'Yard Supervisor 004',
    workDate: '2026-11-17',
    hours: 35,
    status: 'With Timekeeper',
    phase: 'Welding',
  },
];

function open(group: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19' });
      if (p === '/api/v1/me/dashboard/time-sheets')
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          yardSupervisors: ['Yard Supervisor 003', 'Yard Supervisor 004'],
          rows: LINES,
        });
      if (p === '/api/v1/workpacks')
        return json(200, [
          {
            workpackNumber: 'WP-001204',
            projectRef: 'PRJ-139',
            projectName: 'Deck module 001',
            status: 'In Progress',
            departmentRef: 'D',
            drawingRef: 'X',
            activityRef: 'A',
          },
        ]);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/timesheets');
  render(<App />);
  return { user: userEvent.setup() };
}

describe('BPA-148 the Time sheets page of the PPC Team', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA148_theSubtitleNamesThePersonasOwnStepAndTheFlow', async () => {
    open('ppc-team');
    const sub = await screen.findByText(/Your step: With/);
    expect(sub.textContent).toBe('Your step: With PPC Team · flow Supervisor → Timekeeper → Production Supervisor → PPC Team');
    expect(within(sub).getAllByText('PPC Team')).toHaveLength(2);
  });

  it('BPA148_theHeaderHasTheDateRangeAndADownload', async () => {
    open('ppc-team');
    await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });
    expect(screen.getByRole('button', { name: 'Date range' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download time sheets (CSV)' })).toBeInTheDocument();
    expect(screen.getByText(/Data as of .* · Week 47 open/)).toBeInTheDocument();
  });

  it('BPA148_theListHasTheProjectsPickerSearchAndTheWeekLine', async () => {
    const { user } = open('ppc-team');
    const table = await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });
    expect(screen.getByRole('button', { name: /Projects/ })).toBeInTheDocument();
    expect(
      await screen.findByText('Week 47 is open · Week 46 is cut off · November hours lock on 01-Dec-2026'),
    ).toBeInTheDocument();
    const row = within(table).getAllByRole('row')[1];
    expect(within(row).getByRole('link', { name: 'Deck module 001' })).toBeInTheDocument();
    expect(within(row).getByText('With PPC Team')).toHaveClass('step-hl');

    await user.type(screen.getByRole('searchbox', { name: 'Search time sheets' }), 'TS-7700');
    expect(within(table).queryByText('WP-001204')).not.toBeInTheDocument();
    expect(within(table).getByText('TS-7700')).toBeInTheDocument();
  });
});
