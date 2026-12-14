import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-146 CP5 (changed by Ahsan, 3 Dec 2026): the print of a Work Pack is part of the Work Pack detail, in a "Print" tab; there is no page that lists the prints and no option for it (no "Print Work
// Packs" pill, no /workpacks/print route, no "Workpack prints" block on My tasks). Who may see the tab is who may read a print (time-method-analyst, production-planner, production-team; the backend's
// 403 is the real check). The PDF is the backend's, in an iframe (C16, ADR 0004, ADR 0012), with the Checks panel and "Download PDF".
const json = (status: number, body: unknown, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });
const pdf = () =>
  new Response(new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), {
    status: 200,
    headers: { 'Content-Type': 'application/pdf' },
  });

const SUMMARY = {
  workpackNumber: 'WP-001201',
  activityRef: 'A-2201',
  drawingRef: 'DWG-121',
  departmentRef: 'Fabrication',
  projectRef: 'PRJ-139',
  status: 'Released',
  assignmentState: null,
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  approvedPct: null,
  approvedWeekEnding: null,
  earnedManhours: null,
};
const DETAIL = {
  summary: SUMMARY,
  overview: { completionDate: '2026-12-31', phases: [{ phase: 'Cutting', manhours: 80 }], materials: [] },
  workers: [],
  hours: { lines: [], totalHours: 0 },
  progress: [],
};

function open(group: string, print: () => Response = pdf, path = '/workpacks/WP-001201', detail: unknown = DETAIL) {
  const calls = { print: 0, prints: 0 };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/workpacks') return json(200, [SUMMARY]);
      if (p === '/api/v1/workpacks/WP-001201') return json(200, detail);
      if (p === '/api/v1/workpacks/WP-001201/history') return json(200, { items: [], total: 0 });
      if (p === '/api/v1/workpacks/WP-001201/open-tasks') return json(200, []);
      if (p === '/api/v1/workpacks/WP-001201/print') {
        calls.print += 1;
        return print();
      }
      if (p === '/api/v1/workpack-prints') {
        calls.prints += 1;
        return json(200, []);
      }
      if (p === '/api/v1/tasks') return json(200, []);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
  return { calls, user: userEvent.setup() };
}

describe('BPA-146 the print of a Work Pack is in its detail', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    URL.createObjectURL = vi.fn(() => 'blob:print');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it.each(['time-method-analyst', 'production-planner', 'production-team'])(
    'BPA146_theDetailOffersThePrintTabTo_%s',
    async (group) => {
      open(group);
      expect(await screen.findByRole('tab', { name: 'Print' })).toBeInTheDocument();
    },
  );

  it.each(['project-engineer', 'ppc-team', 'supervisor', 'workpack-owner', 'project-manager'])(
    'BPA146_theDetailHasNoPrintTabFor_%s',
    async (group) => {
      open(group);
      await screen.findByRole('tab', { name: 'Overview' });
      expect(screen.queryByRole('tab', { name: 'Print' })).not.toBeInTheDocument();
    },
  );

  it('BPA146_thePrintTabShowsThePdfTheChecksAndDownload', async () => {
    const { user, calls } = open('time-method-analyst');
    await user.click(await screen.findByRole('tab', { name: 'Print' }));

    const frame = await screen.findByTitle('Workpack print WP-001201');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('src', 'blob:print');
    const checks = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(checks).getByText('Print available')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled();
    expect(calls.print).toBe(1);
  });

  it('BPA146_viewPrintSitsAtTheTopRightBesideTheWorkPackNumberAndOpensThePrintTab', async () => {
    const printed = { ...DETAIL, overview: { ...DETAIL.overview, print: { generatedAt: '2026-12-03T08:00:00Z' } } };
    const { user } = open('time-method-analyst', pdf, '/workpacks/WP-001201', printed);
    expect(await screen.findByText('Printed 03-Dec-2026')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'View print' });
    expect(button).toHaveClass('button--primary'); // solid, white text (the portal's primary button)
    const head = button.closest('.page-header') as HTMLElement; // the page header: the number on the left, the button at the right
    expect(head).not.toBeNull();
    expect(within(head).getByRole('heading', { level: 1, name: 'Work Pack WP-001201' })).toBeInTheDocument();
    expect(within(screen.getByRole('tabpanel')).queryByRole('button', { name: 'View print' })).not.toBeInTheDocument(); // no longer in the Overview
    await user.click(screen.getByRole('tab', { name: 'Workers' }));
    expect(screen.getByRole('button', { name: 'View print' })).toBeInTheDocument(); // it stays on every tab
    await user.click(screen.getByRole('button', { name: 'View print' }));
    expect(screen.getByRole('tab', { name: 'Print' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTitle('Workpack print WP-001201')).toBeInTheDocument();
  });

  it('BPA146_viewPrintScrollsDownToThePrintView', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll; // jsdom has no layout, so the call is what is checked
    const printed = { ...DETAIL, overview: { ...DETAIL.overview, print: { generatedAt: '2026-12-03T08:00:00Z' } } };
    const { user } = open('time-method-analyst', pdf, '/workpacks/WP-001201', printed);
    await user.click(await screen.findByRole('button', { name: 'View print' }));
    await screen.findByTitle('Workpack print WP-001201');
    expect(scroll).toHaveBeenCalledTimes(1);
    expect((scroll.mock.contexts[0] as HTMLElement).id).toBe('panel-Print'); // the print panel is what scrolls into view
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    // opening the tab by hand does not scroll
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await user.click(screen.getByRole('tab', { name: 'Print' }));
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it('BPA146_theOverviewHasNoViewPrintButtonForAGroupWithoutThePrintTab', async () => {
    const printed = { ...DETAIL, overview: { ...DETAIL.overview, print: { generatedAt: '2026-12-03T08:00:00Z' } } };
    open('project-engineer', pdf, '/workpacks/WP-001201', printed);
    expect(await screen.findByText('Printed 03-Dec-2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View print' })).not.toBeInTheDocument();
  });

  it('BPA146_thePrintIsNotFetchedUntilTheTabIsOpened', async () => {
    const { calls } = open('time-method-analyst');
    await screen.findByRole('tab', { name: 'Print' });
    expect(calls.print).toBe(0);
  });

  it('BPA146_aWorkPackThatIsNotScheduledSaysSoAndCannotBeDownloaded', async () => {
    const { user } = open('time-method-analyst', () =>
      json(404, { status: 404, title: 'Not Found', detail: 'Workpack print not available' }, 'application/problem+json'),
    );
    await user.click(await screen.findByRole('tab', { name: 'Print' }));
    expect(await screen.findByText('No print before the Work Pack is scheduled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeDisabled();
    expect(screen.queryByTitle('Workpack print WP-001201')).not.toBeInTheDocument();
  });

  it('BPA146_downloadShowsTheBanner', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { user } = open('time-method-analyst');
    await user.click(await screen.findByRole('tab', { name: 'Print' }));
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    expect(await screen.findByText('WP-001201 print downloaded (PDF).')).toBeInTheDocument();
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('BPA146_aRefusalOfTheBackendShowsItsTextInTheTab', async () => {
    const { user } = open('time-method-analyst', () =>
      json(403, { status: 403, title: 'Forbidden', detail: 'Your groups do not allow this call' }, 'application/problem+json'),
    );
    await user.click(await screen.findByRole('tab', { name: 'Print' }));
    expect(await screen.findByText('Your groups do not allow this call')).toBeInTheDocument();
  });

  // Changed on purpose (BPA-148, Ahsan, 11 Dec 2026): the Print Work Packs pill and its page are back for the Time & Method Analyst, as the prototype draws them; My tasks still has no print block.
  it('BPA146_thereIsNoPrintBlockOnMyTasksAndThePillIsOnTheWorkPacksPage', async () => {
    const { calls } = open('time-method-analyst', pdf, '/workpacks');
    await screen.findByRole('heading', { level: 1, name: 'Work Packs' });
    expect(screen.getByRole('link', { name: 'Print Work Packs' })).toHaveAttribute('href', '/workpacks/print');
    cleanup();
    open('time-method-analyst', pdf, '/tasks');
    await screen.findByRole('heading', { level: 1, name: 'My tasks' });
    expect(screen.queryByRole('region', { name: 'Workpack prints' })).not.toBeInTheDocument();
    expect(calls.prints).toBe(0);
  });

  // Changed on purpose (BPA-148): the print list route is back, for the Time & Method Analyst only.
  it('BPA148_thePrintWorkPacksPageIsForTheTimeAndMethodAnalyst', async () => {
    open('time-method-analyst', pdf, '/workpacks/print');
    expect(await screen.findByRole('heading', { level: 1, name: 'Print Work Packs' })).toBeInTheDocument();
    cleanup();
    open('ppc-team', pdf, '/workpacks/print');
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
  });
});
