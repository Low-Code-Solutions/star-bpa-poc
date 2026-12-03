import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { App } from '@/App';

// BPA-146 (Ahsan, 4 Dec 2026): the Manpower and Time sheets pages show their name once, in the page header. The section under it no longer repeats it with its own icon, heading and sub-line (the section
// keeps its filter and its region name for assistive technology). The Man-hours page was checked: its sections have their own titles ("Man-hours and progress", "Man-hours by phase"), so it is unchanged.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function open(group: string, path: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/me/dashboard/time-sheets')
        return json(200, { from: '2026-11-13', to: '2026-11-19', yardSupervisors: [], rows: [] });
      if (p === '/api/v1/me/dashboard/manpower')
        return json(200, { from: '2026-11-13', to: '2026-11-19', directHire: 0, rental: 0, positions: [] });
      if (p === '/api/v1/me/dashboard/man-hours')
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workpacks: 0,
          estimatedHours: 0,
          plannedHours: 0,
          earnedHours: 0,
          actualHours: 0,
          phases: [],
        });
      if (p === '/api/v1/me/dashboard/work-pack-hours') return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] });
      if (p === '/api/v1/me/dashboard/workers') return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] });
      if (p === '/api/v1/tasks') return json(200, []);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

const visibleHeadings = (name: string) =>
  screen.queryAllByRole('heading', { name }).filter((h) => !h.classList.contains('visually-hidden'));

describe('BPA-146 a page name is drawn once', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA146_manpowerHasOneVisibleHeadingAndNoSecondTitleBlock', async () => {
    open('production-planner', '/manpower');
    await screen.findByRole('heading', { level: 1, name: 'Manpower' });
    await screen.findByRole('region', { name: 'Manpower' }); // the section is still there, named for assistive technology
    expect(visibleHeadings('Manpower')).toHaveLength(1);
    expect(document.querySelector('.section-panel__title:not(.visually-hidden)')).toBeNull();
    expect(document.querySelector('.section-panel__sub')).toBeNull();
  });

  it('BPA146_timeSheetsHasOneVisibleHeadingAndNoSecondTitleBlock', async () => {
    open('supervisor', '/timesheets');
    await screen.findByRole('heading', { level: 1, name: 'Time sheets' });
    await screen.findByRole('region', { name: 'Time sheets' });
    expect(visibleHeadings('Time sheets')).toHaveLength(1);
    expect(document.querySelector('.section-panel__title:not(.visually-hidden)')).toBeNull();
    expect(document.querySelector('.section-panel__sub')).toBeNull();
  });

  it('BPA146_manHoursKeepsItsTwoSectionsWithTheirOwnTitles', async () => {
    open('production-planner', '/man-hours');
    await screen.findByRole('heading', { level: 1, name: 'Man-hours' });
    expect(visibleHeadings('Man-hours')).toHaveLength(1);
    expect(await screen.findByRole('heading', { level: 2, name: 'Man-hours and progress' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Man-hours by phase' })).toBeInTheDocument();
  });
});
