import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-128: "Where is work waiting?" (docs/ui-prototype/03-Personas-all.html, section 3; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-128.md). BPA-127 built the section; these
// tests prove the four scenarios. Jira's user names ("tk.user") are the prototype's; the portal's personas are the Camunda groups (C8), so "tk.user" is `timekeeper`. The figures come
// from the WireMock `work` read (a fetch stub here) and carry "Demo data" until the real read exists. Which tests passed before the code (guards) is in the plan.
type Role = {
  group: string;
  task: string;
  count: number;
  unit: 'Work Packs' | 'Time sheets' | 'Weeks';
  oldestWaitHours?: number;
};
type Status = { status: 'Draft' | 'Released' | 'In Progress'; count: number; roles: Role[] };

const STATUSES: Status[] = [
  {
    status: 'Draft',
    count: 3,
    roles: [
      { group: 'time-method-analyst', task: 'Confirm Work Pack', count: 2, unit: 'Work Packs', oldestWaitHours: 20 },
      { group: 'project-engineer', task: 'Sign off Work Pack release', count: 1, unit: 'Work Packs', oldestWaitHours: 8 },
    ],
  },
  {
    status: 'Released',
    count: 3,
    roles: [
      { group: 'production-planner', task: 'Schedule Work Pack', count: 1, unit: 'Work Packs', oldestWaitHours: 30 },
      { group: 'production-team', task: 'Submit Worker assignment', count: 2, unit: 'Work Packs', oldestWaitHours: 12 },
    ],
  },
  {
    status: 'In Progress',
    count: 6,
    roles: [
      { group: 'supervisor', task: 'Book daily hours', count: 6, unit: 'Work Packs' },
      { group: 'timekeeper', task: 'Validate hours', count: 6, unit: 'Time sheets', oldestWaitHours: 55 },
      { group: 'production-supervisor', task: 'Approve hours', count: 2, unit: 'Time sheets', oldestWaitHours: 47 },
      { group: 'ppc-team', task: 'Final approval of hours', count: 3, unit: 'Time sheets', oldestWaitHours: 48 },
    ],
  },
];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function open(group: string, statuses: Status[] = STATUSES) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path === '/api/v1/me') {
        return json(200, { username: group, groups: [group] });
      }
      if (path === '/api/v1/business-date') {
        return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      }
      if (path === '/api/v1/me/projects') {
        return json(200, [{ projectRef: 'PRJ-139' }]);
      }
      if (path === '/mock/api/v1/me/dashboard/work') {
        return json(200, { from: '2026-11-13', to: '2026-11-19', statuses, tasksPending: [] });
      }
      if (path.startsWith('/mock/')) {
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          workpacks: 0,
          estimatedHours: 0,
          workers: 0,
          directHire: 0,
          rental: 0,
        });
      }
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/');
  render(<App />);
}

const waiting = () => screen.findByRole('region', { name: 'Where is work waiting?' });
const card = (region: HTMLElement, role: RegExp) => within(region).getByRole('button', { name: role });

describe('BPA-128 where work is waiting', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA128_statusColumnAndRoleCards', async () => {
    open('project-manager');
    const user = userEvent.setup();
    const region = await waiting();

    await user.click(await within(region).findByRole('tab', { name: /Released/ }));

    const planner = card(region, /Production Planner.*Schedule Work Pack/);
    const team = card(region, /Production Team.*Submit Worker assignment/);
    expect(planner).toHaveTextContent('1');
    expect(team).toHaveTextContent('2');
    // the template draws the role above the task, on two lines: two elements, and no " · " (Jira's text joins them)
    expect(within(planner).getByText('Production Planner')).not.toBe(within(planner).getByText('Schedule Work Pack'));
    expect(planner.textContent).not.toContain(' · ');
    expect(within(region).queryByRole('button', { name: /Confirm Work Pack/ })).not.toBeInTheDocument(); // the Draft cards are not shown
  });

  it('BPA128_ownCard', async () => {
    open('timekeeper');
    const region = await waiting();

    expect(await within(region).findByRole('tab', { name: /In Progress/, selected: true })).toBeInTheDocument();
    const own = card(region, /Timekeeper.*Validate hours/);
    expect(within(own).getByText('You')).toBeInTheDocument();
    expect(own).toHaveAttribute('aria-current', 'true');
    expect(card(region, /Supervisor.*Book daily hours/)).not.toHaveAttribute('aria-current');
  });

  it('BPA128_overdue', async () => {
    open('timekeeper');
    const region = await waiting();

    const wait = (role: RegExp, text: string) => within(card(region, role)).getByText(text);
    expect(await within(region).findByText('Oldest waiting 55 h')).toHaveClass('role-card__wait--bad');
    expect(wait(/Production Supervisor.*Approve hours/, 'Oldest waiting 47 h')).not.toHaveClass('role-card__wait--bad'); // from 48 h (BPA-74)
    expect(wait(/PPC Team.*Final approval of hours/, 'Oldest waiting 48 h')).toHaveClass('role-card__wait--bad');
  });

  it('BPA128_nothingWaiting', async () => {
    const empty = STATUSES.map((s) => ({
      ...s,
      roles: s.roles.map((r) => (r.group === 'project-engineer' ? { ...r, count: 0, oldestWaitHours: undefined } : r)),
    }));
    open('project-engineer', empty);
    const region = await waiting();

    const pe = await within(region).findByRole('button', { name: /Project Engineer.*Sign off Work Pack release/ });
    expect(within(pe).getByText('0')).toBeInTheDocument();
    expect(within(pe).getByText('Work Packs')).toBeInTheDocument();
    expect(pe.textContent).not.toContain('Oldest waiting');
  });
});
