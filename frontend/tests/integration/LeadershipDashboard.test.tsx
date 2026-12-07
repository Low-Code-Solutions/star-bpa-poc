import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { App } from '@/App';

// BPA-122 (option 2 of the PR discussion, 2 Dec 2026): the leadership persona may read the dashboard only, so the backend answers 403 for its tasks, Work Packs and notifications
// (LeadershipScopeFilter). The persona Dashboard's Summary and Needs attention must not read them and must not show "We couldn't load your data". The Leadership Dashboard itself is
// BPA-118. ASSUMPTION: the texts below (no source names them).
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const FORBIDDEN = ['/api/v1/tasks', '/api/v1/workpacks', '/api/v1/me/notifications'];
let taskReadCalls: string[] = [];

function open(group: string) {
  taskReadCalls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') {
        return json(200, { username: group, groups: [group] });
      }
      if (p === '/api/v1/business-date') {
        return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      }
      if (p === '/api/v1/me/projects') {
        return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      }
      if (FORBIDDEN.includes(p)) {
        taskReadCalls.push(p);
        if (group !== 'leadership') {
          return json(200, []);
        }
        return json(403, {
          status: 403,
          title: 'Forbidden',
          detail: 'Your groups do not allow this call, or the CSRF token is missing',
        });
      }
      // BPA-118 checkpoint 3: leadership draws every section, so the dashboard reads answer a valid empty body (not [])
      if (p === '/api/v1/me/dashboard/work')
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          statuses: [],
          tasksPending: [],
          readiness: { drafts: 0, ready: 0, waitingMaterials: 0, waitingDrawing: 0, waitingRevision: 0 },
          signals: { retractionsWaiting: 0, fmsRowsNotRead: 0, reopenedWeeks: [], cbs: [] },
          openTasks: [],
        });
      if (p === '/api/v1/me/dashboard/man-hours')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workpacks: 0, estimatedHours: 0 });
      if (p === '/api/v1/me/dashboard/manpower')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workers: 0, directHire: 0, rental: 0 });
      if (p === '/api/v1/me/dashboard/work-pack-hours') return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] });
      if (p === '/api/v1/me/dashboard/projects') return json(200, { rows: [] });
      if (p === '/api/v1/me/dashboard/time-sheets')
        return json(200, { from: '2026-11-13', to: '2026-11-19', yardSupervisors: [], rows: [] });
      if (p === '/api/v1/me/dashboard/workers') return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] });
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/');
  render(<App />);
}

describe('BPA-122 leadership Dashboard', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA122_leadershipSummaryAndNeedsAttentionShowNoError', async () => {
    open('leadership');

    const summary = await screen.findByRole('region', { name: 'Summary' });
    const attention = await screen.findByRole('region', { name: 'Needs attention' });

    // BPA-118 checkpoint 3 (changed from the BPA-122 stub text, decision of the Build Lead, 7 Dec 2026): Summary is the prototype's sentence, not "No tasks for your role"
    expect(
      await within(summary).findByText(
        'No week is locked yet, so earned man-hours are not stated. In the selected dates, no time sheets were returned. Right now, no hours have waited over 48 h.',
      ),
    ).toBeInTheDocument();
    expect(within(summary).queryByText('No tasks for your role: Leadership reads the dashboard only.')).not.toBeInTheDocument();
    // BPA-118 PR 2 (changed from the BPA-122 stub text): Needs attention is the nine rules of the prototype, none of them firing here
    expect(await within(attention).findAllByText('Nothing needs attention')).toHaveLength(3);
    expect(screen.queryByText('We couldn’t load your data.')).not.toBeInTheDocument();
    expect(within(summary).queryByRole('button', { name: /My open tasks/ })).not.toBeInTheDocument();
  });

  it('BPA122_leadershipDoesNotCallTheTaskWorkPackOrNotificationReads', async () => {
    open('leadership');
    await screen.findByRole('region', { name: 'Needs attention' });
    await within(await screen.findByRole('region', { name: 'Summary' })).findByText(/No week is locked yet/);

    expect(taskReadCalls).toEqual([]);
  });

  // Guard (passes before the code): another persona still reads its tasks and shows its tiles.
  it('BPA122_otherPersonasStillReadTheirTasks', async () => {
    open('supervisor');

    const summary = await screen.findByRole('region', { name: 'Summary' });
    expect(await within(summary).findByRole('button', { name: /My open tasks/ })).toBeInTheDocument();
    expect(taskReadCalls).toContain('/api/v1/tasks');
  });
});
