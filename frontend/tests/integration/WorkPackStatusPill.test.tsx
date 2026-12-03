import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { App } from '@/App';

// BPA-146 CP0, row A19: the Status column of the Work Packs list is coloured bold text, not plain text.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const ROW = {
  activityRef: 'A-2201',
  drawingRef: 'DWG-118',
  departmentRef: 'Fabrication',
  assignmentState: null,
  plannedStartDate: null,
  plannedEndDate: null,
  approvedPct: null,
  earnedManhours: null,
  latestLockedWeek: null,
};

describe('BPA-146 the Status column of the Work Packs list', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA146_theStatusCellIsColouredBoldText', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: Request) => {
        const p = new URL(input.url).pathname;
        if (p === '/api/v1/me') return json(200, { username: 'ppc-team', groups: ['ppc-team'] });
        if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
        if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
        if (p === '/api/v1/workpacks') {
          return json(200, [
            { ...ROW, workpackNumber: 'WP-000001', status: 'Draft', projectRef: 'PRJ-139' },
            { ...ROW, workpackNumber: 'WP-000002', status: 'In Progress', projectRef: 'PRJ-139' },
          ]);
        }
        return json(200, []);
      }),
    );
    window.history.pushState({}, '', '/workpacks');
    render(<App />);

    const table = await screen.findByRole('table');
    const draft = (await within(table).findByText('WP-000001')).closest('tr') as HTMLElement;
    const progress = (await within(table).findByText('WP-000002')).closest('tr') as HTMLElement;
    expect(within(draft).getByText('Draft')).toHaveClass('status-pill', 'status-pill--draft');
    expect(within(progress).getByText('In Progress')).toHaveClass('status-pill', 'status-pill--in-progress');
  });
});
