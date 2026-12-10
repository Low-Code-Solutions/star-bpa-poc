import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';
import { canOpenModule, canOpenSubPage, canUseChat, menuFor } from '@/features/navigation/navigation';
import { sectionsFor } from '@/features/dashboard/sections';

// BPA-145 guard (decision of Ahsan, 9 Dec 2026): persona access work for the eleven other personas must not change Leadership, which BPA-118 owns. Every Leadership cell is written out
// as it is on main on 9 Dec 2026. If this test fails, a change touched a Leadership menu item, route, Dashboard section or action: undo it, do not edit this test.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const LEADERSHIP_MENU = ['Dashboard', 'Tasks pending', 'Work Packs', 'Time sheets', 'Manpower', 'Man-hours', 'Projects'];
const LABELS = [
  'Dashboard',
  'My tasks',
  'Messages',
  'Tasks pending',
  'Work Packs',
  'Time sheets',
  'Manpower',
  'Man-hours',
  'Projects',
];
const DENIED = "You don't have access to this page";

function open(path: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: 'leadership', groups: ['leadership'] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

describe('BPA-145 Leadership is unchanged', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA145_leadershipMenuIsAsOnMain', async () => {
    expect(menuFor(['leadership']).map((m) => m.label)).toEqual(LEADERSHIP_MENU);
    open('/');
    const nav = (await screen.findAllByRole('navigation', { name: 'Main' }))[0];
    await waitFor(() => expect(within(nav).getAllByRole('link').length).toBeGreaterThan(0));
    const shown = within(nav)
      .getAllByRole('link')
      .map((link) => LABELS.find((label) => link.textContent?.startsWith(label)) ?? '')
      .filter(Boolean);
    expect(shown).toEqual(LEADERSHIP_MENU);
  });

  it('BPA145_leadershipDashboardSectionsAreAsOnMain', () => {
    expect(sectionsFor(['leadership'])).toEqual([1, 2, 3, 4, 5]); // BPA-148 (Ahsan, 10 Dec 2026): sections 6 (Tasks pending, now the Tasks pending page) and 7 to 9 left the Dashboard on purpose; they are the Man-hours and Manpower pages
  });

  it('BPA145_leadershipRouteGuardsAreAsOnMain', () => {
    const g = ['leadership'];
    for (const module of ['wps', 'sheets', 'mp', 'mh', 'projects'] as const) expect(canOpenModule(g, module), module).toBe(true);
    expect(canOpenSubPage(g, 'project')).toBe(true); // a project on one page
    expect(canOpenSubPage(g, 'schedule')).toBe(false);
    expect(canOpenSubPage(g, 'assignments')).toBe(false);
    expect(canUseChat(g)).toBe(false); // ADR 0005: no chat for a leadership-only user
  });

  it.each(['/workpacks', '/timesheets', '/manpower', '/man-hours', '/projects'])('BPA145_leadershipOpens_%s', async (path) => {
    open(path);
    const nav = await screen.findAllByRole('navigation', { name: 'Main' });
    expect(nav.length).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByRole('heading', { name: DENIED })).not.toBeInTheDocument();
  });
});
