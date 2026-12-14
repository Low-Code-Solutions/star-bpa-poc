import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-148 (Ahsan, 14 Dec 2026): the Leadership Dashboard header as the prototype draws it: "All N projects" and "Data as of … · Week n open" under the title, the date range, "Filters (0)" and a
// download at the right, and under the header the Projects picker (name and stage per project, chips) at the left and the stage segment at the right.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ROWS = [
  { projectRef: 'PRJ-139', name: 'Deck module', stage: 'In Progress', health: 'On plan', live: true },
  { projectRef: 'PRJ-140', name: 'Subsea skid', stage: 'Quotation', health: 'Behind plan', live: false },
];

function open() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: 'leadership', groups: ['leadership'] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/api/v1/me/dashboard/projects') return json(200, { rows: ROWS });
      if (p === '/api/v1/me/dashboard/work')
        return json(200, { from: '2026-11-13', to: '2026-11-19', statuses: [], waiting: [], tasksPending: [] });
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/');
  render(<App />);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('BPA148 Leadership Dashboard header', () => {
  it('BPA148_theHeaderShowsTheProjectCountTheDataLineRangeFiltersAndDownload', async () => {
    open();
    expect(await screen.findByText('All 2 projects')).toBeInTheDocument();
    expect(await screen.findByText(/Data as of .* · Week 47 open/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dates' })).toHaveTextContent('13-Nov-2026 – 19-Nov-2026');
    expect(screen.getByRole('button', { name: 'Filters (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it('BPA148_theProjectsPickerShowsNameAndStageAndTheStageSegmentSitsAtTheRight', async () => {
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Projects: All (2) ▾' }));
    const dialog = screen.getByRole('dialog', { name: 'Projects' });
    expect(await within(dialog).findByText('PRJ-139 Deck module')).toBeInTheDocument();
    expect(within(dialog).getByText('Quotation')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'In Progress only' }));
    expect(await screen.findByRole('button', { name: 'Projects: 1 of 2 ▾' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Stage' })).toBeInTheDocument();
  });
});
