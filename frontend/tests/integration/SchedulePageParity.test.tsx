import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';

// BPA-146 CP4 (rows E1 to E3): the Schedule page of the Production Planner matches docs/ui-prototype: the sub-title, the Released and In Progress Work Packs, an icon action per row ("Schedule" for a Work Pack
// whose task is open, "View" otherwise), and a pager of ten. ASSUMPTION (the prototype; Khitaba's default): In Progress Work Packs are listed too, with "View".
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const row = (n: number, status: string, start: string | null = null) => ({
  workpackNumber: `WP-${String(n).padStart(6, '0')}`,
  status,
  projectRef: 'PRJ-139',
  activityRef: 'A-2201',
  drawingRef: 'DWG-118',
  departmentRef: 'Fabrication',
  assignmentState: null,
  plannedStartDate: start,
  plannedEndDate: start ? '2026-11-20' : null,
  approvedPct: null,
  earnedManhours: null,
  approvedWeekEnding: null,
});

function open(rows: unknown[], tasks: unknown[] = []) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: 'production-planner', groups: ['production-planner'] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/workpacks') return json(200, rows);
      if (p === '/api/v1/tasks') return json(200, tasks);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/workpacks/schedule');
  render(<App />);
}

const numbers = () =>
  within(screen.getByRole('table', { name: 'Schedule' }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0].textContent);

describe('BPA-146 the Schedule page matches the prototype', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA146_theSubtitleSaysWhatTheListIsFor', async () => {
    open([row(1, 'Released')]);
    expect(await screen.findByText('Schedule Released Work Packs · planned dates are fixed once saved')).toBeInTheDocument();
  });

  it('BPA146_theListHasReleasedAndInProgressWorkPacksOnly', async () => {
    open([row(1, 'Draft'), row(2, 'Released'), row(3, 'In Progress', '2026-11-10'), row(4, 'Completed', '2026-11-01')]);
    await screen.findByRole('table', { name: 'Schedule' });
    await waitFor(() => expect(numbers()).toEqual(['WP-000002', 'WP-000003']));
  });

  it('BPA146_aRowWithAnOpenTaskHasAScheduleIconActionAndTheOthersHaveView', async () => {
    open(
      [row(2, 'Released'), row(3, 'In Progress', '2026-11-10')],
      [
        {
          key: '77',
          name: 'Schedule Work Pack',
          elementId: 'UserTask_ScheduleWorkPack',
          processInstanceKey: '9',
          workpackNumber: 'WP-000002',
          creationDate: '2026-11-01T06:00:00Z',
        },
      ],
    );
    const table = await screen.findByRole('table', { name: 'Schedule' });
    const schedule = await within(table).findByRole('button', { name: 'Schedule WP-000002' });
    expect(schedule).toHaveAttribute('title', 'Schedule');
    expect(schedule).toHaveClass('row-action--icon');
    expect(schedule.querySelector('svg')).not.toBeNull();
    const view = within(table).getByRole('link', { name: 'View WP-000003' });
    expect(view).toHaveAttribute('title', 'View');
    expect(view).toHaveClass('row-action--icon');
  });

  it('BPA146_theListPagesTenRowsAtATime', async () => {
    open(Array.from({ length: 12 }, (_, i) => row(i + 1, 'Released')));
    await screen.findByRole('table', { name: 'Schedule' });
    await waitFor(() => expect(numbers()).toHaveLength(10));
    expect(screen.getByText('1–10 of 12')).toBeInTheDocument();
  });
});
