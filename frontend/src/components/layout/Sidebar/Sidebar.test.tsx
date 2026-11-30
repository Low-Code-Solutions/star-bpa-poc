import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@tests/test-utils';
import { Sidebar } from './Sidebar';

// BPA-72 started the navigation of the portal; BPA-126 made it the one menu of the templates (Dashboard, My tasks, then the modules of the persona; docs/ui-prototype). The
// order and the items per persona are in Navigation.test.tsx; these test the component on its own. The backend's 403 is the real check; the menu only hides items.
describe('Sidebar', () => {
  afterEach(cleanup);

  it('offers Dashboard, My tasks and Projects to a user whose group is not in the table', () => {
    render(<Sidebar />);

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: 'My tasks' })).toHaveAttribute('href', '/tasks');
    expect(within(nav).getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/projects');
  });

  it('offers Work Packs and Time sheets to the PPC Team, and no "Users and projects" (it is an action of Projects)', () => {
    render(<Sidebar groups={['ppc-team']} />);

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Work Packs' })).toHaveAttribute('href', '/workpacks');
    expect(within(nav).getByRole('link', { name: 'Time sheets' })).toHaveAttribute('href', '/timesheets');
    expect(within(nav).queryByRole('link', { name: 'Users and projects' })).not.toBeInTheDocument();
  });

  it('does not offer Work Packs to a supervisor', () => {
    render(<Sidebar groups={['supervisor']} />);

    expect(screen.queryByRole('link', { name: 'Work Packs' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Time sheets' })).toBeInTheDocument();
  });

  // BPA-77: Projects is for every persona, so the item is there whatever the groups (none, one, or the PPC Team).
  it.each([[[]], [['supervisor']], [['ppc-team']]])('offers Projects to the groups %j', (groups: string[]) => {
    render(<Sidebar groups={groups} />);

    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/projects');
  });

  it('shows the number of open tasks on My tasks only when there are some', () => {
    const { rerender } = render(<Sidebar groups={['supervisor']} taskCount={3} />);
    expect(screen.getByRole('link', { name: /^My tasks/ })).toHaveTextContent('3');

    rerender(<Sidebar groups={['supervisor']} taskCount={0} />);
    expect(screen.getByRole('link', { name: 'My tasks' })).not.toHaveTextContent('0');
  });
});
