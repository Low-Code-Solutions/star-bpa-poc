import { afterEach, describe, expect, it } from 'vitest';
import { Route, Routes } from 'react-router';
import userEvent from '@testing-library/user-event';
import { cleanup, render, screen, within } from '@tests/test-utils';
import { StackedShareBars } from '@/components/common/BarList';
import { TasksPendingTable, type PendingTaskRow } from './TasksPendingTable';

// BPA-148: Tasks pending shows its open tasks as a table, ten a page, with View; Work Pack status by project pages ten projects.
const tasks = (n: number): PendingTaskRow[] =>
  Array.from({ length: n }, (_, i) => ({
    projectRef: `FC-2026-${String(i + 1).padStart(3, '0')}`,
    group: 'supervisor',
    task: 'Book hours',
    workpackNumber: `WP-8${String(i + 1).padStart(5, '0')}`,
    waitHours: i,
  }));

describe('Tasks pending table and status bars', () => {
  afterEach(cleanup);

  it('BPA148_theTasksPendingTableHasTenRowsAPageOldestFirst', async () => {
    const user = userEvent.setup();
    render(<TasksPendingTable rows={tasks(23)} />);
    const table = screen.getByRole('table', { name: 'Open tasks' });
    expect(within(table).getAllByRole('row')).toHaveLength(11); // header + 10
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('22 h'); // the longest wait first
    expect(screen.getByText('1–10 of 23')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(within(table).getAllByRole('row')).toHaveLength(11);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(within(table).getAllByRole('row')).toHaveLength(4); // header + 3
  });

  it('BPA148_theOpenTasksSearchNarrowsTheRowsByWorkPackPersonaTaskOrProject', async () => {
    const user = userEvent.setup();
    render(<TasksPendingTable rows={tasks(23)} />);
    const table = screen.getByRole('table', { name: 'Open tasks' });

    await user.type(screen.getByRole('searchbox', { name: 'Search open tasks' }), 'wp-800007');
    expect(within(table).getAllByRole('row')).toHaveLength(2); // header and the one Work Pack
    expect(within(table).getByText('WP-800007')).toBeInTheDocument();
    expect(screen.queryByText(/of 23/)).not.toBeInTheDocument(); // one page: no pager

    await user.clear(screen.getByRole('searchbox', { name: 'Search open tasks' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search open tasks' }), 'nothing like this');
    expect(within(table).getByText(/Nothing matches your search or filters/)).toBeInTheDocument();
  });

  it('BPA148_theOpenTasksFilterNarrowsByPersonaTaskAndProjectAndClearGivesThemBack', async () => {
    const user = userEvent.setup();
    const rows: PendingTaskRow[] = [
      { projectRef: 'FC-2026-001', group: 'supervisor', task: 'Book hours', workpackNumber: 'WP-800001', waitHours: 5 },
      {
        projectRef: 'FC-2026-001',
        group: 'production-team',
        task: 'Submit Worker assignment',
        workpackNumber: 'WP-800002',
        waitHours: 9,
      },
      { projectRef: 'FC-2026-002', group: 'ppc-team', task: 'Approve hours', workpackNumber: 'WP-800003', waitHours: 2 },
    ];
    render(<TasksPendingTable rows={rows} />);
    const table = screen.getByRole('table', { name: 'Open tasks' });
    expect(within(table).getAllByRole('row')).toHaveLength(4);

    await user.click(screen.getByRole('button', { name: 'Filter' }));
    await user.click(within(screen.getByRole('group', { name: 'Project' })).getByRole('checkbox', { name: /FC-2026-001/ }));
    expect(within(table).getAllByRole('row')).toHaveLength(3); // the two tasks of FC-2026-001
    expect(within(table).queryByText('WP-800003')).not.toBeInTheDocument();

    await user.click(within(screen.getByRole('group', { name: 'Task' })).getByRole('checkbox', { name: /Book hours/ }));
    expect(within(table).getAllByRole('row')).toHaveLength(2); // project AND task
    expect(within(table).getByText('WP-800001')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(within(table).getAllByRole('row')).toHaveLength(4);
  });

  it('BPA148_viewOpensTheWorkPackOfTheTask', async () => {
    const user = userEvent.setup();
    render(
      <Routes>
        <Route
          path="/"
          element={
            <TasksPendingTable
              rows={[tasks(1)[0], { projectRef: 'FC-2026-002', group: 'project-manager', task: 'Approve the week' }]}
            />
          }
        />
        <Route path="/workpacks/:n" element={<p>Work Pack page</p>} />
      </Routes>,
    );
    expect(screen.getAllByRole('button', { name: /^View / })).toHaveLength(1); // the week has no Work Pack
    await user.click(screen.getByRole('button', { name: 'View Book hours of WP-800001' }));
    expect(await screen.findByText('Work Pack page')).toBeInTheDocument();
  });

  it('BPA148_workPackStatusByProjectPagesTenProjects', async () => {
    const user = userEvent.setup();
    const rows = Array.from({ length: 25 }, (_, i) => ({
      name: `P${i + 1}`,
      total: 4,
      segments: [{ label: 'Draft', count: 4, color: '#b88a00' }],
    }));
    render(<StackedShareBars rows={rows} onOpen={() => {}} />);
    expect(screen.getAllByRole('button', { name: /^Open Work Packs for / })).toHaveLength(10);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('button', { name: 'Open Work Packs for P11' })).toBeInTheDocument();
  });
});
