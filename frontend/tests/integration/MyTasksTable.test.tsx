import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-146 (Ahsan, 4 Dec 2026, replaces BPA-137's "No data for this selection" on My tasks): the My tasks page lists the open tasks in a table like the other lists (Task, Work Pack, Created, an icon action),
// with no second "My tasks" heading under the page header, and an empty list says so in one line inside the table ("No open tasks. ..."), not in the big "No data for this selection" card (whose text is about
// filters and date ranges, which this page has none of). The loading and error states are unchanged (BPA-137). The accessible name of a task's action is what its button was called before ("Book hours WP-000002").
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const task = (n: number, name: string, elementId: string, workpackNumber: string | null = 'WP-000002') => ({
  key: `22517998136950${String(n).padStart(2, '0')}`,
  name,
  elementId,
  processInstanceKey: '9',
  ...(workpackNumber ? { workpackNumber } : {}),
  creationDate: '2026-11-18T06:00:00Z',
});

function open(group: string, tasks: unknown[] | 'fail') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/tasks')
        return tasks === 'fail' ? json(500, { status: 500, title: 'Internal Server Error', detail: 'boom' }) : json(200, tasks);
      if (p.startsWith('/api/v1/tasks/'))
        return json(200, { ...task(1, 'Book hours', 'UserTask_BookHours'), variables: {}, validationMessages: [] });
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/tasks');
  render(<App />);
  return { user: userEvent.setup() };
}

describe('BPA-146 the My tasks page', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA146_myTasksNamesItselfOnceInThePageHeader', async () => {
    open('supervisor', [task(1, 'Book hours', 'UserTask_BookHours')]);
    await screen.findByRole('table', { name: 'My tasks' });
    expect(screen.getAllByRole('heading', { name: 'My tasks' })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'My tasks' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'My tasks' })).toBeInTheDocument(); // the section keeps its name for assistive technology
  });

  it('BPA146_theTasksAreATableWithTaskWorkPackAndCreated', async () => {
    open('supervisor', [
      task(1, 'Book hours', 'UserTask_BookHours'),
      task(2, 'Sign off release', 'UserTask_SignOffRelease', 'WP-000009'),
    ]);
    const table = await screen.findByRole('table', { name: 'My tasks' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Task', 'Reference', 'Details', 'Waiting', 'Action']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(
      rows.map((r) =>
        within(r)
          .getAllByRole('cell')
          .slice(0, 3)
          .map((c) => c.textContent),
      ),
    ).toEqual([
      ['Book hours', 'WP-000002', 'Created 18-Nov-2026'],
      ['Sign off Work Pack release', 'WP-000009', 'Created 18-Nov-2026'], // the prototype's name for the task (CP3)
    ]);
  });

  it('BPA_newestTaskComesFirstInMyTasks', async () => {
    open('supervisor', [
      { ...task(1, 'Book hours', 'UserTask_BookHours', 'WP-000001'), creationDate: '2026-11-10T06:00:00Z' },
      { ...task(2, 'Book hours', 'UserTask_BookHours', 'WP-000003'), creationDate: '2026-11-18T06:00:00Z' },
      { ...task(3, 'Book hours', 'UserTask_BookHours', 'WP-000002'), creationDate: '2026-11-14T06:00:00Z' },
    ]);
    const table = await screen.findByRole('table', { name: 'My tasks' });

    const rows = within(table).getAllByRole('row').slice(1);

    expect(rows.map((r) => within(r).getAllByRole('cell')[1].textContent)).toEqual(['WP-000003', 'WP-000002', 'WP-000001']);
  });

  it('BPA146_aTaskWithNoWorkPackShowsADash', async () => {
    open('supervisor', [task(1, 'Book hours', 'UserTask_BookHours', null)]);
    const table = await screen.findByRole('table', { name: 'My tasks' });
    expect(within(within(table).getAllByRole('row')[1]).getAllByRole('cell')[1]).toHaveTextContent('–');
  });

  it('BPA146_theActionIsAnIconButtonNamedLikeTheTaskButtonWas', async () => {
    open('supervisor', [task(1, 'Book hours', 'UserTask_BookHours')]);
    const table = await screen.findByRole('table', { name: 'My tasks' });
    const action = within(table).getByRole('button', { name: 'Book hours WP-000002' });
    expect(action).toHaveAttribute('title', 'Open');
    expect(action).toHaveClass('row-action--icon');
    expect(action.querySelector('svg')).not.toBeNull();
    expect(action).toBeEnabled();
  });

  it('BPA146_aTaskWithNoScreenHasADisabledAction', async () => {
    open('supervisor', [task(1, 'Something new', 'UserTask_NotBuiltYet')]);
    const table = await screen.findByRole('table', { name: 'My tasks' });
    expect(within(table).getByRole('button', { name: 'Something new WP-000002' })).toBeDisabled();
  });

  it('BPA146_theActionOpensTheTaskInPlace', async () => {
    const { user } = open('supervisor', [task(1, 'Book hours', 'UserTask_BookHours')]);
    await user.click(await screen.findByRole('button', { name: 'Book hours WP-000002' }));
    expect(await screen.findByRole('heading', { name: 'Book daily hours' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/tasks');
  });

  it('BPA146_moreThanTenTasksPageTenAtATime', async () => {
    open(
      'supervisor',
      Array.from({ length: 12 }, (_, i) =>
        task(i + 1, 'Book hours', 'UserTask_BookHours', `WP-${String(i + 1).padStart(6, '0')}`),
      ),
    );
    const table = await screen.findByRole('table', { name: 'My tasks' });
    expect(within(table).getAllByRole('row')).toHaveLength(11);
    expect(screen.getByText('1–10 of 12')).toBeInTheDocument();
  });

  it('BPA146_noTasksSaysSoInOneLineInTheTableNotInTheBigCard', async () => {
    open('supervisor', []);
    const table = await screen.findByRole('table', { name: 'My tasks' });
    expect(within(table).getByText('No open tasks. Tasks appear here when a Work Pack needs your action.')).toBeInTheDocument();
    expect(screen.queryByText('No data for this selection')).not.toBeInTheDocument();
    expect(document.querySelector('.state-empty')).toBeNull();
  });

  it('BPA146_aFailedReadStillShowsTheErrorStateAndNoTable', async () => {
    open('supervisor', 'fail');
    expect(await screen.findByText('We couldn’t load your data.')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'My tasks' })).not.toBeInTheDocument();
  });
});
