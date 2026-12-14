import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-118 checkpoint 6 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-118.md section 13): the Leadership header's Export opens "Download a report" (docs/ui-prototype/02-Leadership-dashboard.html).
// Today is 19 Nov 2026; the dashboard range is the open week 13 to 19 Nov.
const saved = vi.hoisted(() => ({ calls: [] as { blob: Blob; name: string }[] }));
vi.mock('@/utils/download', () => ({ saveBlob: (blob: Blob, name: string) => saved.calls.push({ blob, name }) }));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const PROJECTS = {
  rows: [
    {
      projectRef: 'PRJ-139',
      name: 'Synthetic Package A',
      stage: 'In Progress',
      health: 'On plan',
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
  saved.calls = [];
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
const textOf = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new TextDecoder('utf-8', { ignoreBOM: true }).decode(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
const drawer = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Export' }));
  return screen.findByRole('dialog', { name: 'Download a report' });
};

describe('BPA-118 Leadership export', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA118_aReportDownloadsAsACsvNamedAfterItsScopeAndDates', async () => {
    open();
    const dialog = await drawer();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Download Project report' }));

    await waitFor(() => expect(saved.calls).toHaveLength(1));
    expect(saved.calls[0].name).toBe('Project report – All projects – 13-Nov-2026 to 19-Nov-2026.csv');
    const text = await textOf(saved.calls[0].blob);
    expect(text.startsWith('\uFEFFProject,Name,Stage,Work Packs')).toBe(true);
    expect(text).toContain('PRJ-139,Synthetic Package A,In Progress,4,800,40,-60,50');
    expect(
      await within(dialog).findByText('Downloaded Project report – All projects – 13-Nov-2026 to 19-Nov-2026 (2 rows).'),
    ).toBeInTheDocument();
  });

  it('BPA118_aToDateBeforeTheFromDateShowsTheErrorAndDisablesTheDownloads', async () => {
    open();
    const dialog = await drawer();

    fireEvent.change(within(dialog).getByLabelText('To'), { target: { value: '2026-11-01' } });

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('To date must not be before From date');
    expect(within(dialog).getByRole('button', { name: 'Download Project report' })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Download Project report' }));
    expect(saved.calls).toHaveLength(0);
  });

  it('BPA118_theExportReadsItsOwnDatesAndTheDashboardDatesDoNotChange', async () => {
    open();
    const dialog = await drawer();

    fireEvent.change(within(dialog).getByLabelText('From'), { target: { value: '2026-11-01' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Download Workpack Report' }));

    await waitFor(() => expect(saved.calls).toHaveLength(1));
    expect(queries.some((q) => q.get('from') === '2026-11-01' && q.get('to') === '2026-11-19')).toBe(true);
    expect(saved.calls[0].name).toBe('Workpack Report – All projects – 01-Nov-2026 to 19-Nov-2026.csv');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await userEvent.click(screen.getByRole('button', { name: /13-Nov-2026|Date range|Dates/ }));
    expect(screen.getByLabelText('From')).toHaveValue('2026-11-13');
  });

  it('BPA118_withNoProjectSelectedTheDownloadsAreDisabledAndSayWhy', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: /^Projects:/ }));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Projects' })).getByRole('button', { name: 'Deselect all' }),
    );
    const dialog = await drawer();

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Select at least one project to download a report');
    expect(within(dialog).getByRole('button', { name: 'Download Project report' })).toBeDisabled();
  });

  it('BPA118_aReportWithNoRowsDownloadsAHeaderOnlyFile', async () => {
    open();
    const dialog = await drawer();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Download Monthly Manhour Trend Report (by CBS)' }));

    await waitFor(() => expect(saved.calls).toHaveLength(1));
    expect(await textOf(saved.calls[0].blob)).toBe('\uFEFFCBS,Budget h,Earned h,Actual h');
  });
});
