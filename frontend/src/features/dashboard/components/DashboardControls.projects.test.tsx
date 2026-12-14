import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '@tests/test-utils';
import { DashboardControls } from './DashboardControls';

const ALL = Array.from({ length: 123 }, (_, i) => `FC-2026-${String(i + 1).padStart(3, '0')}`);
const setProjects = vi.fn();

vi.mock('../DashboardFilters', () => ({
  useDashboardFilters: () => ({
    from: '2026-11-13',
    to: '2026-11-19',
    allProjects: ALL,
    projects: ALL,
    setRange: vi.fn(),
    setProjects,
    attrs: { facilityType: [], health: [], yardConstruction: [] },
    setAttrs: vi.fn(),
    ready: true,
  }),
}));
vi.mock('./LeadershipControls', () => ({
  useIsLeadership: () => false,
  StageSegment: () => null,
  QuickPicks: () => null,
  LeadershipFilters: () => null,
  LeadershipExport: () => null,
}));

describe('Projects popover of the dashboard', () => {
  it('lists every project in a scrolling list, with a search box that narrows it and a count of the selection', async () => {
    const user = userEvent.setup();
    render(<DashboardControls />);
    await user.click(screen.getByRole('button', { name: /Projects: All \(123\)/ }));
    const dialog = screen.getByRole('dialog', { name: 'Projects' });
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(123);
    expect(within(dialog).getByText('123 of 123 selected')).toBeTruthy();
    await user.type(within(dialog).getByRole('searchbox', { name: 'Search projects' }), '2026-01');
    expect(within(dialog).getAllByRole('checkbox').length).toBeLessThan(123);
    expect(within(dialog).getByLabelText('FC-2026-010')).toBeTruthy();
    await user.clear(within(dialog).getByRole('searchbox', { name: 'Search projects' }));
    await user.type(within(dialog).getByRole('searchbox', { name: 'Search projects' }), 'nothing');
    expect(within(dialog).getByText('No project matches')).toBeTruthy();
  });
});
