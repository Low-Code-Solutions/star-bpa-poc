import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-118 checkpoint 8 (plan section 13): the Leadership header's Filters drawer, the prototype's global one (docs/ui-prototype/02-Leadership-dashboard.html): Facility Type, Project health and Yard Construction (no Contract, plan Q6).
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const PROJECTS = {
  rows: [
    {
      projectRef: 'PRJ-139',
      name: 'Synthetic Package A',
      stage: 'In Progress',
      health: 'Behind plan',
      facilityType: 'Module',
      live: true,
      workpacks: 4,
      estimatedHours: 800,
      earnedPct: 40,
      deltaHours: -60,
    },
    {
      projectRef: 'PRJ-140',
      name: 'Synthetic Package B',
      stage: 'In Progress',
      health: 'On plan',
      facilityType: 'Skid',
      yardConstruction: 'Fabrication Engineering',
      live: true,
      workpacks: 2,
      estimatedHours: 300,
      earnedPct: 50,
      deltaHours: 10,
    },
  ],
};
const WORK_PACK_HOURS = {
  from: '2026-11-13',
  to: '2026-11-19',
  rows: [
    {
      workpackNumber: 'WP-1',
      projectRef: 'PRJ-139',
      phases: ['Cutting'],
      estimatedHours: 100,
      earnedHours: 40,
      actualHours: 50,
      status: 'In Progress',
    },
  ],
};

let queries: URLSearchParams[] = [];
function open() {
  queries = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const p = url.pathname;
      if (p === '/api/v1/me') return json(200, { username: 'leadership', groups: ['leadership'] });
      if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-140' }]);
      if (p === '/api/v1/me/dashboard/projects') return json(200, PROJECTS);
      if (p === '/api/v1/me/dashboard/work-pack-hours') {
        queries.push(url.searchParams);
        return json(200, WORK_PACK_HOURS);
      }
      if (p === '/api/v1/me/dashboard/work')
        return json(200, {
          from: '2026-11-13',
          to: '2026-11-19',
          statuses: [],
          tasksPending: [],
          progress: { earnedHours: 0, estimatedHours: 0 },
        });
      if (p === '/api/v1/me/dashboard/man-hours')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workpacks: 0, estimatedHours: 0, phases: [] });
      if (p === '/api/v1/me/dashboard/manpower')
        return json(200, { from: '2026-11-13', to: '2026-11-19', workers: 0, positions: [] });
      return json(200, []);
    }),
  );
  cleanup();
  render(<App />);
}
const drawer = async () => {
  await userEvent.click(await screen.findByRole('button', { name: /^Filters/ }));
  return screen.findByRole('dialog', { name: 'Filters' });
};

describe('BPA-118 Leadership filters', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA118_theFiltersDrawerHasTheThreeGroupsOfThePrototypeAndNoContract', async () => {
    open();
    const dialog = await drawer();

    for (const group of ['Facility Type', 'Project health', 'Yard Construction']) {
      expect(within(dialog).getByRole('group', { name: group })).toBeInTheDocument();
    }
    expect(within(dialog).queryByRole('group', { name: /Contract|CRPO/ })).not.toBeInTheDocument();
    expect(await within(dialog).findByLabelText('Module (1)')).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Yard Construction' })).toBeEnabled(); // BPA-148: the project's yard construction is stored text now (ASSUMPTION)
    expect(await within(dialog).findByLabelText('Fabrication Engineering (1)')).toBeInTheDocument();
  });

  it('BPA148_pickingAYardConstructionNarrowsTheProjectsAndShowsAChip', async () => {
    open();
    const dialog = await drawer();

    await userEvent.click(await within(dialog).findByLabelText('Fabrication Engineering (1)'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    expect(await screen.findByText('Yard Construction: Fabrication Engineering')).toBeInTheDocument();
    await waitFor(() => expect(queries.some((q) => q.getAll('project').join(',') === 'PRJ-140')).toBe(true));
  });

  it('BPA118_pickingAFacilityTypeNarrowsTheProjectsAndShowsAChip', async () => {
    open();
    const dialog = await drawer();

    await userEvent.click(await within(dialog).findByLabelText('Module (1)'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    expect(await screen.findByText('Facility Type: Module')).toBeInTheDocument();
    await waitFor(() => expect(queries.some((q) => q.getAll('project').join(',') === 'PRJ-139')).toBe(true));
  });

  it('BPA118_doneOnAnUntouchedDrawerKeepsAHandPickedSelection', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: /^Projects:/ }));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Projects' })).getByLabelText('Add PRJ-140 to the selection'),
    );
    const dialog = await drawer();
    await within(dialog).findByLabelText('Module (1)');
    queries.length = 0;

    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument());
    expect(queries.every((q) => q.getAll('project').join(',') === 'PRJ-139')).toBe(true);
    expect(screen.getByRole('button', { name: 'Projects: 1 of 2 ▾' })).toBeInTheDocument();
  });

  it('BPA118_clearAllRemovesTheChipsAndSelectsEveryProjectAgain', async () => {
    open();
    let dialog = await drawer();
    await userEvent.click(await within(dialog).findByLabelText('Module (1)'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    await screen.findByText('Facility Type: Module');

    dialog = await drawer();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByText('Facility Type: Module')).not.toBeInTheDocument());
    await waitFor(() => expect(queries.some((q) => q.getAll('project').sort().join(',') === 'PRJ-139,PRJ-140')).toBe(true));
  });
});
