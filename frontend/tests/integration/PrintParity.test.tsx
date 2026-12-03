import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-146 CP5 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-146.md, rows F1 to F12): the Print Work Packs list and the print preview match docs/ui-prototype: a search ("Search scheduled Work
// Packs"), a printer icon action per row, the colour of "Not scheduled · no print yet", a pager of ten, the preview sub-title with the project, and the banner "<WP> print downloaded (PDF).".
// Kept as built (said in the plan): the real PDF in the iframe (C16, ADR 0004, ADR 0012: the browser's viewer, not the prototype's A4 mock-up) and the Dashboard's "Workpack prints" block (BPA-10).
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const pdf = () =>
  new Response(new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), {
    status: 200,
    headers: { 'Content-Type': 'application/pdf' },
  });

const wp = (n: number, status = 'Released', project = 'PRJ-139', drawing = 'DWG-121') => ({
  workpackNumber: `WP-${String(n).padStart(6, '0')}`,
  activityRef: 'A-2201',
  drawingRef: drawing,
  departmentRef: 'Fabrication',
  projectRef: project,
  status,
  assignmentState: null,
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  approvedPct: null,
  approvedWeekEnding: null,
  earnedManhours: null,
});
const printed = (n: number) => ({
  workpackNumber: `WP-${String(n).padStart(6, '0')}`,
  drawingRef: 'DWG-121',
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  generatedAt: '2026-11-02T08:00:00Z',
});

function open(path: string, rows: unknown[], prints: unknown[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: 'time-method-analyst', groups: ['time-method-analyst'] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/workpacks') return json(200, rows);
      if (p === '/api/v1/workpack-prints') return json(200, prints);
      if (p.startsWith('/api/v1/workpacks/') && p.endsWith('/print')) return pdf();
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

const numbers = () =>
  within(screen.getByRole('table', { name: 'Print Work Packs' }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0].textContent);

describe('BPA-146 Print Work Packs matches the prototype', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    URL.createObjectURL = vi.fn(() => 'blob:print-preview');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA146_theListHasASearchThatMatchesAnyCell', async () => {
    open('/workpacks/print', [wp(1), wp(2, 'Released', 'PRJ-140'), wp(3)], [printed(1), printed(2)]);
    await screen.findByRole('table', { name: 'Print Work Packs' });
    const search = screen.getByRole('searchbox', { name: 'Search scheduled Work Packs' });
    expect(search).toHaveAttribute('placeholder', 'Search scheduled Work Packs');
    expect(numbers()).toHaveLength(3);

    await userEvent.setup().type(search, 'PRJ-140');

    await waitFor(() => expect(numbers()).toEqual(['WP-000002']));
  });

  it('BPA146_aSearchWithNoMatchSaysSo', async () => {
    open('/workpacks/print', [wp(1)], [printed(1)]);
    await screen.findByRole('table', { name: 'Print Work Packs' });
    await userEvent.setup().type(screen.getByRole('searchbox', { name: 'Search scheduled Work Packs' }), 'zzz');
    expect(
      await screen.findByText('Nothing matches your search or filters. Clear filters or widen the date range.'),
    ).toBeInTheDocument();
  });

  it('BPA146_theActionIsAPrinterIconAndAnUnscheduledRowHasNone', async () => {
    open('/workpacks/print', [wp(1), wp(2)], [printed(1)]);
    const table = await screen.findByRole('table', { name: 'Print Work Packs' });
    const action = within(table).getByRole('link', { name: 'Print WP-000001' });
    expect(action).toHaveAttribute('title', 'Print');
    expect(action).toHaveAttribute('href', '/workpacks/print/WP-000001');
    expect(action).toHaveClass('row-action--icon');
    expect(action.querySelector('svg')).not.toBeNull();
    const unscheduled = within(table).getByText('WP-000002').closest('tr')!;
    expect(within(unscheduled).getByText('Not scheduled · no print yet')).toBeInTheDocument();
    expect(within(unscheduled).queryByRole('link')).not.toBeInTheDocument();
  });

  it('BPA146_theListPagesTenRowsAtATime', async () => {
    const rows = Array.from({ length: 12 }, (_, i) => wp(i + 1));
    open(
      '/workpacks/print',
      rows,
      rows.map((_, i) => printed(i + 1)),
    );
    await screen.findByRole('table', { name: 'Print Work Packs' });
    await waitFor(() => expect(numbers()).toHaveLength(10));
    expect(screen.getByText('1–10 of 12')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Next page' }));
    expect(numbers()).toEqual(['WP-000011', 'WP-000012']);
  });

  it('BPA146_thePreviewSubtitleNamesTheProject', async () => {
    open('/workpacks/print/WP-000001', [wp(1)], [printed(1)]);
    expect(await screen.findByText('WP-000001 · PRJ-139 · PDF')).toBeInTheDocument();
  });

  it('BPA146_downloadingShowsTheBannerOfThePrototype', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    open('/workpacks/print/WP-000001', [wp(1)], [printed(1)]);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Download PDF' }));
    expect(await screen.findByText('WP-000001 print downloaded (PDF).')).toBeInTheDocument();
    click.mockRestore();
  });
});
