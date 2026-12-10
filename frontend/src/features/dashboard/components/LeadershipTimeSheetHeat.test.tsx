import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '@tests/test-utils';
import { LeadershipTimeSheetHeat } from './LeadershipTimeSheetHeat';

// BPA-148: the heatmap pages its rows, 10 a page, with the shared Pager.
const ROWS = Array.from({ length: 23 }, (_, i) => ({
  id: String(i),
  workpackNumber: `WP-${800000 + i}`,
  yardSupervisor: `Yard Supervisor ${String(i + 1).padStart(3, '0')}`,
  workDate: '2026-11-17',
  hours: 8,
  status: 'Draft',
  phase: 'Cutting',
}));
const ok = (data: unknown) => ({ data, isPending: false, isLoading: false, isError: false, error: null });
vi.mock('../hooks/useDashboardReads', () => ({
  useDashboardTimeSheets: () => ok({ from: '', to: '', yardSupervisors: [], rows: ROWS }),
  useDashboardWorkPackHours: () => ok({ rows: [] }),
  useDashboardProjects: () => ok({ rows: [] }),
}));

describe('Production Time Sheet heatmap', () => {
  it('BPA148_theHeatmapShowsTenRowsAPageAndStartsAgainAtPageOneWhenTheViewChanges', async () => {
    const user = userEvent.setup();
    render(<LeadershipTimeSheetHeat />);
    await user.click(screen.getByRole('tab', { name: 'Yard Supervisor' }));
    const table = screen.getByRole('table', { name: 'Production Time Sheet heatmap' });
    expect(within(table).getAllByRole('row')).toHaveLength(11);
    expect(screen.getByText('1–10 of 23')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('11–20 of 23')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Project' }));
    expect(screen.queryByText('11–20 of 23')).not.toBeInTheDocument();
  });
});
