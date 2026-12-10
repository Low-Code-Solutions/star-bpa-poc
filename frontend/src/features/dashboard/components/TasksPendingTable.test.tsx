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
