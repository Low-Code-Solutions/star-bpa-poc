import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-134: the Work Pack print preview (docs/ui-prototype/03-Personas-all.html, tt 'print'; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-134.md). The preview is the
// backend PDF in an iframe (C16, ADR 0004, ADR 0012) beside the template's Checks panel. The PDF's own text (sign boxes, Traceability No., "Page 1 of 1", "Cutting sheet: Not
// available") is proved by backend tests in the BPA-10 template Task, not here; this file proves what React does with the answer of GET /api/v1/workpacks/{n}/print.
const PRINTED = {
  workpackNumber: 'WP-001201',
  drawingRef: 'DWG-121',
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  generatedAt: '2026-11-02T08:00:00Z',
};

const row = (workpackNumber: string, status: string) => ({
  workpackNumber,
  activityRef: 'A-2201',
  drawingRef: 'DWG-121',
  departmentRef: 'Fabrication',
  projectRef: 'PRJ-139',
  status,
  assignmentState: null,
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  approvedPct: null,
  approvedWeekEnding: null,
  earnedManhours: null,
});

type PrintAnswer = () => Response | Promise<Response>;

const json = (status: number, body: unknown, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });
const pdf = () =>
  new Response(new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), {
    status: 200,
    headers: { 'Content-Type': 'application/pdf' },
  });
const problem = (status: number, detail: string) =>
  json(status, { status, title: 'Problem', detail }, 'application/problem+json');

function fakeBackend(groups: string[], print: PrintAnswer = pdf) {
  const calls = { print: 0 };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path === '/api/v1/me') {
        return json(200, { username: groups[0], groups });
      }
      if (path === '/api/v1/me/projects') {
        return json(200, [{ projectRef: 'PRJ-139' }]);
      }
      if (path === '/api/v1/workpacks') {
        return json(200, [row('WP-001201', 'Released'), row('WP-001210', 'Released')]);
      }
      if (path === '/api/v1/workpack-prints') {
        return json(200, [PRINTED]);
      }
      if (path.startsWith('/api/v1/workpacks/') && path.endsWith('/print')) {
        calls.print += 1;
        return print();
      }
      return json(200, []);
    }),
  );
  return calls;
}

function open(path: string) {
  window.history.pushState({}, '', path);
  render(<App />);
}

describe('BPA-134 Work Pack print preview', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    URL.createObjectURL = vi.fn(() => 'blob:print-preview');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA134_previewOfAScheduledWorkPack', async () => {
    fakeBackend(['time-method-analyst']);
    open('/workpacks/print/WP-001201');

    const frame = await screen.findByTitle('Workpack print WP-001201');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('src', 'blob:print-preview');
    const checks = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(checks).getByText('Scheduled')).toBeInTheDocument();
    expect(within(checks).getByText('Print available')).toBeInTheDocument();
    expect(within(checks).getByText('Assignment files')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled();
  });

  it('BPA134_notScheduled', async () => {
    fakeBackend(['time-method-analyst'], () => problem(404, 'Workpack print not available'));
    open('/workpacks/print/WP-001210');

    const checks = await screen.findByRole('complementary', { name: 'Checks' });
    expect(within(checks).getByText('Scheduled')).toBeInTheDocument();
    expect(within(checks).getByText('No print before the Work Pack is scheduled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeDisabled();
    expect(screen.queryByTitle(/Workpack print/)).not.toBeInTheDocument();
  });

  // The template's form layout (03-Personas-all.html: grid 1.7fr / 1fr, the block with its "Print preview" heading, the actions bar under both columns).
  it('BPA134_layoutFollowsTheTemplateFormScreen', async () => {
    fakeBackend(['time-method-analyst']);
    open('/workpacks/print/WP-001201');

    const section = await screen.findByRole('region', { name: 'Print preview' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Print preview' })).toBeInTheDocument();
    expect(within(section).getByTitle('Workpack print WP-001201')).toBeInTheDocument();
    // The actions bar sits under the two columns, not inside the preview block.
    expect(within(section).queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Back' })).toBeInTheDocument();
  });
  // Extras (plan section 3).
  it('BPA134_printWorkPacksIsAnActionOfTheWorkPacksPageForTheTimeAndMethodAnalystOnly', async () => {
    fakeBackend(['time-method-analyst']);
    open('/workpacks');
    expect(await screen.findByRole('link', { name: 'Print Work Packs' })).toHaveAttribute('href', '/workpacks/print');

    cleanup();
    fakeBackend(['production-planner']);
    open('/workpacks');
    await screen.findByRole('heading', { name: 'Work Packs' });
    expect(screen.queryByRole('link', { name: 'Print Work Packs' })).not.toBeInTheDocument();
  });

  it('BPA134_theListOffersPrintForAScheduledWorkPackAndNoActionForAnUnscheduledOne', async () => {
    fakeBackend(['time-method-analyst']);
    open('/workpacks/print');

    const table = await screen.findByRole('table', { name: 'Print Work Packs' });
    const scheduled = within(table).getByText('WP-001201').closest('tr')!;
    expect(within(scheduled).getByRole('link', { name: 'Print WP-001201' })).toHaveAttribute(
      'href',
      '/workpacks/print/WP-001201',
    );
    const unscheduled = within(table).getByText('WP-001210').closest('tr')!;
    expect(within(unscheduled).getByText('Not scheduled · no print yet')).toBeInTheDocument();
    expect(within(unscheduled).queryByRole('link', { name: /^Print/ })).not.toBeInTheDocument();
  });

  it('BPA134_breadcrumbAndBack', async () => {
    fakeBackend(['time-method-analyst']);
    open('/workpacks/print/WP-001201');

    const trail = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(trail).getByText('Print Work Packs')).toBeInTheDocument();
    expect(within(trail).getByText('Work Pack print')).toHaveAttribute('aria-current', 'page');
    await userEvent.setup().click(await screen.findByRole('link', { name: 'Back' }));
    expect(await screen.findByRole('table', { name: 'Print Work Packs' })).toBeInTheDocument();
  });

  it('BPA134_aFailureOtherThanTheNotAvailable404ShowsTheErrorStateAndTryAgainReadsAgain', async () => {
    let n = 0;
    const calls = fakeBackend(['time-method-analyst'], () => (n++ === 0 ? problem(500, 'boom') : pdf()));
    open('/workpacks/print/WP-001201');

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('We couldn’t load your data.')).toBeInTheDocument();
    expect(screen.queryByText('No print before the Work Pack is scheduled')).not.toBeInTheDocument();
    await userEvent.setup().click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await screen.findByTitle('Workpack print WP-001201')).toBeInTheDocument();
    expect(calls.print).toBe(2);
  });

  it('BPA134_aWorkPackThatDoesNotExistSaysSo', async () => {
    fakeBackend(['time-method-analyst'], () => problem(404, 'Work Pack not found'));
    open('/workpacks/print/WP-009999');

    expect(await screen.findByText('Work Pack not found')).toBeInTheDocument();
    expect(screen.queryByText('No print before the Work Pack is scheduled')).not.toBeInTheDocument();
  });

  it('BPA134_aRefusalOfTheBackendShowsTheAccessPage', async () => {
    fakeBackend(['time-method-analyst'], () => problem(403, 'Your groups do not allow this call'));
    open('/workpacks/print/WP-001201');

    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
  });

  it('BPA134_anotherGroupReachingTheRouteSeesTheAccessPage', async () => {
    const calls = fakeBackend(['production-planner']);
    open('/workpacks/print/WP-001201');

    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
    expect(calls.print).toBe(0);
  });

  it('BPA134_downloadPdfSavesTheFetchedFile', async () => {
    fakeBackend(['time-method-analyst']);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    open('/workpacks/print/WP-001201');

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Download PDF' }));

    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });
});
