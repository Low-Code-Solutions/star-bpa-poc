import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { cleanup, render, screen, within } from '@tests/test-utils';
import { LeadershipProjectList } from './LeadershipProjectList';

// BPA-148: with 123 projects the Project list and the Timeline page 10 projects at a time with the shared Pager.
const ok = (data: unknown) => ({ data, isPending: false, isLoading: false, isError: false, error: null });
const ROWS = Array.from({ length: 23 }, (_, i) => ({
  projectRef: `FC-2026-${String(i + 1).padStart(3, '0')}`,
  name: `FC-2026-${String(i + 1).padStart(3, '0')} Deck module`,
  stage: 'Fabrication',
  health: 'On plan',
}));
vi.mock('../hooks/useDashboardReads', () => ({
  useDashboardProjects: () => ok({ rows: ROWS }),
  useDashboardWorkPackHours: () => ok({ rows: [] }),
}));
vi.mock('@/features/reference-data', () => ({ useBusinessDate: () => '2026-11-23' }));
vi.mock('../reports/timeline', () => ({
  timeline: () => ({
    axis: { from: '2026-08-07', to: '2027-01-28' },
    todayPct: 50,
    rows: ROWS.map((p) => ({
      ...p,
      start: '2026-09-01',
      end: '2026-12-01',
      leftPct: 10,
      widthPct: 40,
      earnedPct: 30,
      workpacks: [],
    })),
  }),
}));

describe('Leadership Project list paging', () => {
  afterEach(cleanup);

  it('BPA148_theProjectListShowsTenProjectsAPageWithThePager', async () => {
    const user = userEvent.setup();
    render(<LeadershipProjectList />);
    const table = screen.getByRole('table', { name: 'Project list' });
    expect(within(table).getAllByRole('row')).toHaveLength(11); // header + 10
    expect(screen.getByText('1–10 of 23')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('11–20 of 23')).toBeInTheDocument();
  });

  it('BPA148_theTimelineShowsTenProjectsAPageAndTheChevronOpensItsWorkPacks', async () => {
    const user = userEvent.setup();
    render(<LeadershipProjectList />);
    await user.click(screen.getByRole('tab', { name: 'Timeline' }));
    expect(screen.getAllByRole('button', { name: /^Show Work Packs of / })).toHaveLength(10);
    expect(screen.getByText('1–10 of 23')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('11–20 of 23')).toBeInTheDocument();
    const first = screen.getAllByRole('button', { name: /^Show Work Packs of / })[0];
    await user.click(first);
    expect(first).toHaveAttribute('aria-expanded', 'true');
  });
});
