import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { App } from '@/App';
import { canOpenSubPage, menuFor } from '@/features/navigation/navigation';
import access from '@/features/navigation/backendAccess.json';

// BPA-145 (plan BPA-145, section 2): no menu item and no page action of a persona leads to a read the backend refuses. For each of the twelve personas the test opens the Dashboard, every page the
// persona's menu offers and the action pages it may open, with a stub that RECORDS every /api/v1 request, and checks each one against src/features/navigation/backendAccess.json (the backend's rule
// per read, copied from SecurityConfig and the contract). A read that is missing from the file fails too, so the file cannot go stale silently. The /mock reads are WireMock, not the backend.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const GROUPS = Object.keys({
  'time-method-analyst': 1,
  'project-engineer': 1,
  'production-planner': 1,
  'production-team': 1,
  'workpack-owner': 1,
  supervisor: 1,
  timekeeper: 1,
  'production-supervisor': 1,
  'ppc-team': 1,
  'project-manager': 1,
  'cost-controller': 1,
  leadership: 1,
});
const RULES = access as Record<string, string[] | string>;

/** The key of a request in backendAccess.json: ids are written as placeholders. */
function keyOf(method: string, pathname: string) {
  const p = pathname
    .replace(/\/workpacks\/WP-\d+/, '/workpacks/{n}')
    .replace(/\/tasks\/\d+/, '/tasks/{key}')
    .replace(/\/projects\/[^/]+\/master-data/, '/projects/{ref}/master-data')
    .replace(/\/workers\/[A-Z0-9]+$/, '/workers/{badgeNo}')
    .replace(/\/users\/[^/]+\/projects/, '/users/{u}/projects')
    .replace(/\/digital-timesheets\/[^/]+\/lines/, '/digital-timesheets/{id}/lines')
    .replace(/\/hours-submissions\/[^/]+/, '/hours-submissions/{id}')
    .replace(/\/progress-periods\/[^/]+\//, '/progress-periods/{wk}/')
    .replace(/\/assignment-files\/[^/]+\/result/, '/assignment-files/{id}/result')
    .replace(/\/timesheet-files\/[^/]+\/result/, '/timesheet-files/{id}/result')
    .replace(/\/fms-hours-exports\/[^/]+\/file/, '/fms-hours-exports/{id}/file');
  return `${method} ${p}`;
}

let asked: string[] = [];

function open(group: string, path: string) {
  const mine: string[] = [];
  asked = mine; // each page records into its own array: a late request of the previous page cannot land in this one
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const p = url.pathname;
      if (p.startsWith('/api/')) mine.push(keyOf(input.method, p));
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/mock/api/v1/me/dashboard/projects') return json(200, { rows: [] });
      if (p === '/api/v1/me/dashboard/work')
        return json(200, { from: '2026-11-13', to: '2026-11-19', statuses: [], tasksPending: [] });
      if (p === '/api/v1/me/dashboard/man-hours')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workpacks: 0, estimatedHours: 0 });
      if (p === '/api/v1/me/dashboard/work-pack-hours') return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] });
      if (p === '/api/v1/me/dashboard/manpower')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workers: 0, directHire: 0, rental: 0 });
      if (p === '/api/v1/me/dashboard/workers') return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] });
      if (p === '/api/v1/me/dashboard/time-sheets')
        return json(200, { from: '2026-11-13', to: '2026-11-19', yardSupervisors: [], rows: [] });
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

async function settled() {
  await screen.findAllByRole('heading');
  // the reads are chained (/me, /me/projects, then the page's own): wait until no new request has come for 120 ms, at most 2 s
  let seen = -1;
  for (let waited = 0; waited < 2000; waited += 120) {
    if (asked.length === seen) return;
    seen = asked.length;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
}

/** The pages to open for a persona: the Dashboard, its menu items and the action pages it may open. */
function pagesOf(group: string): string[] {
  const pages = new Set<string>(['/']);
  for (const item of menuFor([group])) pages.add(item.to.split('#')[0] || '/');
  if (canOpenSubPage([group], 'print')) pages.add('/workpacks/print');
  if (canOpenSubPage([group], 'assignments')) pages.add('/projects/assignments');
  if (canOpenSubPage([group], 'schedule')) pages.add('/workpacks/schedule');
  if (menuFor([group]).some((item) => item.to === '/workpacks')) pages.add('/workpacks/WP-000001'); // the detail, from the Work Packs list
  if (menuFor([group]).some((item) => item.to === '/manpower')) pages.add('/manpower/E1021'); // the Worker page
  if (group === 'leadership') pages.add('/projects/PRJ-139'); // the simulated project page: no backend read
  return [...pages];
}

describe('BPA-145 no page or menu item leads to a read the backend refuses', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each(GROUPS)(
    'BPA145_noPageOrMenuItemCallsAReadTheBackendRefuses_%s',
    async (group) => {
      const refused: string[] = [];
      const unmapped: string[] = [];
      for (const page of pagesOf(group)) {
        cleanup();
        open(group, page);
        await settled();
        for (const key of new Set(asked)) {
          const allowed = RULES[key];
          if (!Array.isArray(allowed)) unmapped.push(`${key} (on ${page})`);
          else if (!allowed.includes(group)) refused.push(`${key} (on ${page})`);
        }
      }
      expect(unmapped, 'reads missing from backendAccess.json').toEqual([]);
      expect(refused, `reads the backend refuses for ${group}`).toEqual([]);
    },
    90_000,
  );

  it('BPA145_backendAccessJsonAgreesWithTheContractGroups', () => {
    // the paths of api/openapi.yaml that carry x-groups (a one-line list under their GET) must match the JSON exactly; read by a line scan, so no YAML package is needed
    const lines = readFileSync('../api/openapi.yaml', 'utf8').split(/\r?\n/);
    let path = '';
    let checked = 0;
    for (const line of lines) {
      const pathMatch = line.match(/^ {2}(\/api\/v1\/\S+):\s*$/);
      if (pathMatch) path = pathMatch[1];
      const groupsMatch = line.match(/^\s+x-groups: \[(.*)\]\s*$/);
      if (!groupsMatch || !path) continue;
      if (path.includes('/me/dashboard/projects')) continue; // leadership only, simulated, no backend read
      const groups = groupsMatch[1].split(',').map((g) => g.trim());
      const key = `GET ${path.replace('{projectRef}', '{ref}')}`;
      expect([...((RULES[key] as string[] | undefined) ?? [])].sort(), key).toEqual([...groups].sort());
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(7);
  });
});
