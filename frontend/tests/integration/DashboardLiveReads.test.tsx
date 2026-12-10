import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';

// BPA-140 (S2 of BPA-138; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-140.md): the work, man-hours and Work Pack hours reads come from the backend, so their widgets lose the
// "Demo data" chip, a failed read shows "Try again", and the request carries the range and the projects with the session and no X-Persona header. The fetch is stubbed, like the other
// integration tests. (Written after the change, not before: a departure from the test-first rule, recorded in the plan.)
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Seen = { path: string; query: URLSearchParams; persona: string | null };

function fakeBackend(group: string, failing: string[] = []) {
  const seen: Seen[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const path = url.pathname;
      seen.push({ path, query: url.searchParams, persona: input.headers.get('X-Persona') });
      if (path === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (path === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (path === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (failing.includes(path)) return json(500, { detail: 'boom' });
      if (path === '/api/v1/me/dashboard/work') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          statuses: [
            { status: 'Draft', count: 3, roles: [] },
            { status: 'Released', count: 2, roles: [] },
            { status: 'In Progress', count: 5, roles: [] },
          ],
          tasksPending: [{ type: 'Draft Work Packs', value: 3, unit: 'count' }],
          progress: { estimatedHours: 850 },
        });
      }
      if (path === '/api/v1/me/dashboard/man-hours') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workpacks: 8,
          estimatedHours: 850,
          actualHours: 40,
          phases: [{ phase: 'Cutting', estimatedHours: 550, actualHours: 24 }],
        });
      }
      if (path === '/api/v1/me/dashboard/work-pack-hours') {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          rows: [
            {
              workpackNumber: 'WP-910006',
              projectRef: 'PRJ-139',
              phases: ['Cutting'],
              estimatedHours: 160,
              earnedHours: 80,
              actualHours: 24,
            },
          ],
        });
      }
      return json(200, []);
    }),
  );
  return seen;
}

function open(group: string, route = '/', failing: string[] = []) {
  const seen = fakeBackend(group, failing);
  window.history.pushState({}, '', route);
  render(<App />);
  return seen;
}

const section = (title: string) => screen.getByRole('region', { name: title });

describe('BPA-140 live work and man-hours reads', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA140_noDemoChipOnTheThreeReads', async () => {
    open('ppc-team');
    await screen.findByRole('region', { name: 'Summary' });

    await waitFor(() => expect(within(section('Where is work waiting?')).queryByText('Demo data')).not.toBeInTheDocument());

    cleanup();
    open('ppc-team', '/tasks-pending'); // BPA-148: Tasks pending is its own page
    await waitFor(() => expect(within(section('Tasks pending')).queryByText('Demo data')).not.toBeInTheDocument());

    cleanup();
    open('ppc-team', '/man-hours');
    // BPA-148 (Ahsan, 10 Dec 2026): the man-hours widgets are on the Man-hours page, not the Dashboard
    await screen.findByText('850 h');
    for (const title of ['Man-hours and progress', 'Man-hours by phase']) {
      await waitFor(() => expect(within(section(title)).queryByText('Demo data')).not.toBeInTheDocument());
    }
    const table = await screen.findByRole('region', { name: 'Work Pack hours' });
    expect(await within(table).findByText('WP-910006')).toBeInTheDocument();
    expect(within(table).queryByText('Demo data')).not.toBeInTheDocument();
  });

  it('BPA140_anErrorShowsTryAgain', async () => {
    open('ppc-team', '/', ['/api/v1/me/dashboard/work']);
    await screen.findByRole('region', { name: 'Summary' });

    expect(await within(section('Where is work waiting?')).findByRole('button', { name: /Try again/ })).toBeInTheDocument();

    cleanup();
    open('ppc-team', '/man-hours', ['/api/v1/me/dashboard/man-hours']); // BPA-148: the man-hours widgets are on their page
    await screen.findByRole('region', { name: 'Man-hours and progress' });
    expect(await within(section('Man-hours and progress')).findByRole('button', { name: /Try again/ })).toBeInTheDocument();

    cleanup();
    open('ppc-team', '/man-hours', ['/api/v1/me/dashboard/work-pack-hours']);
    expect(
      await within(await screen.findByRole('region', { name: 'Work Pack hours' })).findByRole('button', { name: /Try again/ }),
    ).toBeInTheDocument();
  });

  it('BPA140_theRequestsCarryTheRangeAndTheProjects', async () => {
    const seen = open('ppc-team', '/man-hours'); // BPA-148: the man-hours read is made by the Man-hours page now
    await screen.findByRole('region', { name: 'Man-hours and progress' });
    await waitFor(() => expect(seen.some((s) => s.path === '/api/v1/me/dashboard/man-hours')).toBe(true));

    const reads = seen.filter((s) => /^\/api\/v1\/me\/dashboard\/(work|man-hours|work-pack-hours)$/.test(s.path));
    expect(reads.length).toBeGreaterThan(0);
    for (const r of reads) {
      expect(r.query.get('from')).toBe('2026-11-13');
      expect(r.query.get('to')).toBe('2026-11-19');
      expect(r.query.getAll('project')).toEqual(['PRJ-139', 'PRJ-140']);
      expect(r.persona).toBeNull();
    }
  });
});
