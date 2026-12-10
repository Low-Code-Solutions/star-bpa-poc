import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-146 (Ahsan, 4 Dec 2026): the Time sheets page has ONE table, not two. The old table of "Digital Time sheet ... Ready to book" rows (one per open Book hours task, BPA-126, from before the real read
// existed) is gone; the table that stays is the real one (BPA-130, BPA-142: the time sheet lines with their Yard Supervisor, stage and filters). The Supervisor's way into Book hours is a "Book hours"
// icon on the rows of Work Packs that have an open Book hours task; the Work Packs with no line yet are opened from My tasks (no read lists a time sheet that has no line).
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const BOOK = {
  key: '2251799813695001',
  name: 'Book hours',
  elementId: 'UserTask_BookHours',
  processInstanceKey: '9',
  workpackNumber: 'WP-000002',
  creationDate: '2026-11-18T06:00:00Z',
};
const LINES = [
  {
    id: '3f0c7a52-9e1c-4d6e-8d52-0a1b2c3d4e5f',
    workpackNumber: 'WP-000002',
    yardSupervisor: 'Yard A',
    workDate: '2026-11-17',
    hours: 8,
    status: 'Draft',
    phase: 'Cutting',
  },
  {
    id: '4a1d8b63-0f2d-4e7f-9e63-1b2c3d4e5f60',
    workpackNumber: 'WP-000009',
    yardSupervisor: 'Yard B',
    workDate: '2026-11-17',
    hours: 6,
    status: 'Approved',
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
      if (p === '/api/v1/me/dashboard/time-sheets')
        return json(200, { from: '2026-11-13', to: '2026-11-19', yardSupervisors: ['Yard A', 'Yard B'], rows: LINES });
      if (p === '/api/v1/tasks') return json(200, group === 'supervisor' ? [BOOK] : []);
      if (p === `/api/v1/tasks/${BOOK.key}`) return json(200, { ...BOOK, variables: {}, validationMessages: [] });
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/timesheets');
  render(<App />);
  return { user: userEvent.setup() };
}

describe('BPA-146 the Time sheets page has one table', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it.each(['supervisor', 'timekeeper', 'production-supervisor', 'ppc-team'])(
    'BPA146_theTimeSheetsPageOf_%s_hasExactlyOneTable',
    async (group) => {
      open(group);
      await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });
      expect(screen.getAllByRole('table')).toHaveLength(1);
      expect(screen.queryByRole('table', { name: 'Time sheets' })).not.toBeInTheDocument();
      expect(screen.queryByText('Digital Time sheet')).not.toBeInTheDocument();
      expect(screen.queryByText('Ready to book')).not.toBeInTheDocument();
    },
  );

  it('BPA_theTimeSheetsShowTheNewestWorkDateThenTheNewestWorkPackFirst', async () => {
    open('ppc-team');
    const table = await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });

    const first = within(table).getAllByRole('row')[1];

    expect(within(first).getAllByRole('cell')[1].textContent).toBe('WP-000009'); // same date: the higher Work Pack number first (the read sends WP-000002 first)
  });

  it('BPA146_theSupervisorHasABookHoursIconOnTheRowsOfAWorkPackWithAnOpenTask', async () => {
    open('supervisor');
    const table = await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });
    const book = await within(table).findByRole('button', { name: 'Book hours WP-000002' });
    expect(book).toHaveAttribute('title', 'Book hours');
    expect(book).toHaveClass('row-action--icon');
    expect(book.querySelector('svg')).not.toBeNull();
    const other = within(table).getByText('WP-000009').closest('tr')!;
    expect(within(other).queryByRole('button', { name: /Book hours/ })).not.toBeInTheDocument(); // changed on purpose (BPA-148): every row now has a View button, so only Book hours is checked
  });

  it('BPA146_theIconOpensTheBookHoursTaskInPlace', async () => {
    const { user } = open('supervisor');
    await user.click(await screen.findByRole('button', { name: 'Book hours WP-000002' }));
    expect(await screen.findByRole('heading', { name: 'Book daily hours' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Time sheets' })).toBeInTheDocument();
  });

  it('BPA146_otherGroupsHaveNoBookHoursIcon', async () => {
    open('timekeeper');
    await screen.findByRole('table', { name: 'Time sheets by Yard Supervisor' });
    expect(screen.queryByRole('button', { name: /Book hours/ })).not.toBeInTheDocument();
  });
});
