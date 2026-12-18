import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-148 (Ahsan, 16 Dec 2026): My tasks as the prototype draws it, for every persona: "Data as of … · Week n open", the date range and a download at the right of the header, the Projects picker, a
// "Search tasks" box, and the columns Task, Reference, Details (the project and the D365 references of the Work Pack) and Waiting (hours since the task was created).
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const task = (
  n: number,
  name: string,
  elementId: string,
  workpackNumber: string | null,
  creationDate = '2026-11-18T06:00:00Z',
) => ({
  key: `22517998136950${String(n).padStart(2, '0')}`,
  name,
  elementId,
  processInstanceKey: '9',
  ...(workpackNumber ? { workpackNumber } : {}),
  creationDate,
});

const workPack = (workpackNumber: string, projectRef: string, projectName: string, activityRef: string, drawingRef: string) => ({
  workpackNumber,
  projectRef,
  projectName,
  activityRef,
  drawingRef,
  departmentRef: 'Fabrication',
  status: 'In Progress',
});

const TASKS = [
  task(1, 'Book hours', 'UserTask_BookHours', 'WP-000001', '2026-11-18T06:00:00Z'),
  task(2, 'Book hours', 'UserTask_BookHours', 'WP-000002', '2026-12-10T06:00:00Z'),
  task(3, 'Approve weekly progress', 'UserTask_ApproveWeeklyProgress', null, '2026-12-12T06:00:00Z'),
];
const WORK_PACKS = [
  workPack('WP-000001', 'PRJ-139', 'Deck module', 'A-2301', 'DWG-118'),
  workPack('WP-000002', 'PRJ-140', 'Jacket', 'A-2201', 'DWG-121'),
];

function open(group = 'supervisor') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/tasks') return json(200, TASKS);
      if (p === '/api/v1/workpacks') return json(200, WORK_PACKS);
      if (p === '/api/v1/me/projects')
        return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }, { projectRef: 'PRJ-142' }]);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/tasks');
  render(<App />);
  return { user: userEvent.setup() };
}

const bodyRows = (table: HTMLElement) => within(table).getAllByRole('row').slice(1);
const firstCells = (table: HTMLElement) => bodyRows(table).map((r) => within(r).getAllByRole('cell')[1].textContent);

describe('BPA-148 My tasks filters', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA148_myTasksHeaderShowsTheDataLineTheDateRangeAndADownload', async () => {
    open();
    await screen.findByRole('table', { name: 'My tasks' });
    expect(screen.getByText(/Data as of \d{2}-[A-Z][a-z]{2}-\d{4} \d{2}:\d{2}/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Date range' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download My tasks (CSV)' })).toBeEnabled();
  });

  it('BPA148_theDetailsColumnNamesTheProjectAndTheD365ReferencesOfTheWorkPack', async () => {
    open();
    const table = await screen.findByRole('table', { name: 'My tasks' });
    await within(table).findByText('PRJ-139 Deck module · A-2301 · DWG-118');
    expect(within(table).getByText('PRJ-140 Jacket · A-2201 · DWG-121')).toBeInTheDocument();
  });

  it('BPA148_theWaitingColumnIsTheHoursSinceTheTaskWasCreatedAndTheOldOnesAreMarked', async () => {
    open();
    const table = await screen.findByRole('table', { name: 'My tasks' });
    const waiting = bodyRows(table).map((r) => within(r).getAllByRole('cell')[3]);
    expect(waiting.every((c) => /^\d+ h$/.test(c.textContent ?? ''))).toBe(true);
    expect(waiting[0].querySelector('.list-table__warn')).not.toBeNull(); // waiting more than 48 h
  });

  it('BPA148_searchTasksNarrowsTheRowsByAnyColumn', async () => {
    const { user } = open();
    const table = await screen.findByRole('table', { name: 'My tasks' });
    await within(table).findByText('PRJ-139 Deck module · A-2301 · DWG-118');
    await user.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'jacket');
    expect(firstCells(table)).toEqual(['WP-000002']);
    await user.clear(screen.getByRole('searchbox', { name: 'Search tasks' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'weekly');
    expect(firstCells(table)).toEqual(['–']);
  });

  it('BPA148_aSearchWithNoMatchSaysSoInTheTable', async () => {
    const { user } = open();
    const table = await screen.findByRole('table', { name: 'My tasks' });
    await user.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'zzz');
    expect(
      within(table).getByText('Nothing matches your search or filters. Clear filters or widen the date range.'),
    ).toBeInTheDocument();
  });

  it('BPA148_theProjectsPickerShowsOnlyTheTasksOfTheChosenProject', async () => {
    const { user } = open();
    const table = await screen.findByRole('table', { name: 'My tasks' });
    await within(table).findByText('PRJ-139 Deck module · A-2301 · DWG-118');
    await user.click(screen.getByRole('button', { name: /Projects/ }));
    const panel = await screen.findByRole('dialog', { name: 'Projects' });
    await user.click(within(panel).getByRole('button', { name: 'Deselect all' }));
    await user.click(within(panel).getByRole('checkbox', { name: /PRJ-140/ }));
    expect(firstCells(table)).toEqual(['WP-000002']);
  });

  it('BPA148_theProjectsPickerListsTheUsersProjectsEvenWithNoOpenTask', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: Request) => {
        const p = new URL(input.url).pathname;
        if (p === '/api/v1/me') return json(200, { username: 'supervisor', groups: ['supervisor'] });
        if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
        return json(200, []);
      }),
    );
    window.history.pushState({}, '', '/tasks');
    render(<App />);
    expect(await screen.findByRole('button', { name: /Projects: All \(2\)/ })).toBeInTheDocument();
  });

  it('BPA148_theDateRangeNarrowsTheTasksByTheDayTheyWereCreated', async () => {
    const { user } = open();
    const table = await screen.findByRole('table', { name: 'My tasks' });
    await within(table).findByText('PRJ-139 Deck module · A-2301 · DWG-118');
    expect(bodyRows(table)).toHaveLength(3); // no range chosen: nothing is narrowed
    await user.click(screen.getByRole('button', { name: 'Date range' }));
    const panel = screen.getByRole('dialog', { name: 'Date range' });
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: '2026-12-09' } });
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: '2026-12-13' } });
    expect(firstCells(table)).toEqual(['–', 'WP-000002']); // 12 Dec and 10 Dec; the one of 18 Nov is out
  });
});
