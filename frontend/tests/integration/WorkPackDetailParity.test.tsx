import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { App } from '@/App';

// BPA-146 CP7 (rows H1 to H5, H9, J3, I6): the Work Pack detail matches docs/ui-prototype where the Stories allow: the page header (tile, "Work Pack <number>", sub-title "<project> · <status>", the
// buttons at the right), the Stage and the words of the Assignment, "Date to complete", and the "Hours summary" tiles (Estimated, Earned, Approved actual, Waiting for approval). The Stories' tabs, history and
// open tasks stay (C-J); the prototype's single page is not copied. Phone width: the stylesheet collapses the detail, the tabs and the tiles at 640 px (jsdom has no layout, so the rules are read).
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const SUMMARY = {
  workpackNumber: 'WP-001201',
  activityRef: 'A-2201',
  drawingRef: 'DWG-121',
  departmentRef: 'Fabrication',
  projectRef: 'PRJ-139',
  status: 'In Progress',
  assignmentState: 'Assigned',
  plannedStartDate: '2026-11-03',
  plannedEndDate: '2026-11-06',
  approvedPct: 30,
  approvedWeekEnding: '2026-11-12',
  earnedManhours: 150,
};
const DETAIL = {
  summary: SUMMARY,
  overview: {
    completionDate: '2026-12-31',
    phases: [
      { phase: 'Cutting', manhours: 80 },
      { phase: 'Welding', manhours: 120.5 },
    ],
    materials: [],
    schedule: { plannedStartDate: '2026-11-03', plannedEndDate: '2026-11-06', scheduledBy: 'production-planner' },
    print: { generatedAt: '2026-11-02T08:00:00Z' },
  },
  workers: [],
  hours: {
    lines: [
      { badgeNo: 'E1', workDate: '2026-11-04', phase: 'Cutting', hours: 8, status: 'Approved' },
      { badgeNo: 'E1', workDate: '2026-11-05', phase: 'Cutting', hours: 6.5, status: 'Approved' },
      { badgeNo: 'E2', workDate: '2026-11-05', phase: 'Welding', hours: 4, status: 'Submitted', step: 'Timekeeper' },
      { badgeNo: 'E2', workDate: '2026-11-06', phase: 'Welding', hours: 2, status: 'Draft' },
      { badgeNo: 'E3', workDate: '2026-11-06', phase: 'Welding', hours: 9, status: 'Rejected' },
    ],
    totalHours: 20.5,
  },
  progress: [],
};

function open(detail: unknown = DETAIL, group = 'ppc-team') {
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
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/workpacks/WP-001201');
  render(<App />);
}

const withSummary = (over: Record<string, unknown>, overview: Record<string, unknown> = {}) => ({
  ...DETAIL,
  summary: { ...SUMMARY, ...over },
  overview: { ...DETAIL.overview, ...overview },
});
const value = (term: string) =>
  within(screen.getByRole('region', { name: 'Work Pack summary' })).getByText(term, { selector: 'dt' }).nextElementSibling
    ?.textContent;

describe('BPA-146 the Work Pack detail matches the prototype', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA146_theHeaderIsAPageHeaderWithTheProjectAndStatusAsSubtitle', async () => {
    open();
    const title = await screen.findByRole('heading', { level: 1, name: 'Work Pack WP-001201' });
    expect(title.closest('.page-header')).not.toBeNull();
    expect(await screen.findByText('PRJ-139 · In Progress')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
  });

  it('BPA146_theHeaderButtonsAreAtTheRightOfThePageHeader', async () => {
    open(DETAIL, 'time-method-analyst');
    const button = await screen.findByRole('button', { name: 'View print' });
    expect(button.closest('.page-header__actions')).not.toBeNull();
  });

  it('BPA146_theSummaryShowsTheStageAndTheDateToCompleteAndTheAssignmentInWords', async () => {
    open();
    await screen.findByRole('region', { name: 'Work Pack summary' });
    expect(value('Stage')).toBe('In Progress · Workers assigned · hours being booked');
    expect(value('Assignment')).toBe('Assigned');
    expect(value('Date to complete')).toBe('31-Dec-2026');
    expect(value('Planned')).toBe('03-Nov-2026 to 06-Nov-2026');
    expect(value('Status')).toBe('In Progress');
  });

  it.each([
    ['AwaitingFile', 'Awaiting file'],
    [null, '–'],
  ])('BPA146_theAssignmentWordFor_%s', async (state, word) => {
    open(withSummary({ status: 'Released', assignmentState: state }));
    await screen.findByRole('region', { name: 'Work Pack summary' });
    expect(value('Assignment')).toBe(word);
    expect(value('Stage')).toBe('Released · scheduled and printed · waiting for assignment file');
  });

  it('BPA146_aDraftWorkPackSaysItIsToConfirmAndHasNoDateToCompleteGap', async () => {
    open(
      withSummary(
        { status: 'Draft', assignmentState: null, plannedStartDate: null, plannedEndDate: null },
        { schedule: null, print: null },
      ),
    );
    await screen.findByRole('region', { name: 'Work Pack summary' });
    expect(value('Stage')).toBe('Draft · to confirm');
    expect(value('Planned')).toBe('–');
  });

  it('BPA146_theHoursSummaryTilesAddUpTheLines', async () => {
    open();
    const tiles = await screen.findByRole('region', { name: 'Hours summary' });
    const tile = (label: string) => within(tiles).getByText(label).closest('.hours-tile')?.textContent;
    expect(tile('Estimated')).toContain('200.50'); // 80 + 120.5
    expect(tile('Earned')).toContain('150.00');
    expect(tile('Approved actual')).toContain('14.50'); // the two Approved lines
    expect(tile('Waiting for approval')).toContain('4.00'); // the Submitted line; Draft and Rejected are in neither
  });

  it('BPA148_theHoursSummaryWidgetSitsUnderOpenTasksOnTheRight', async () => {
    open();
    const side = (await screen.findByRole('complementary', { name: 'Hours summary side panel' })) as HTMLElement;
    const row = (label: string) => within(side).getByText(label).closest('.hours-side__row')?.textContent;
    expect(row('Estimated')).toContain('200.50 h');
    expect(row('Earned')).toContain('150 h');
    expect(row('Approved actual')).toContain('14.50 h');
    expect(row('Waiting for approval')).toContain('4 h');
    // the widget follows the Open tasks panel in the same column
    const openTasks = screen.getByRole('complementary', { name: 'Open tasks' });
    expect(openTasks.parentElement).toBe(side.parentElement);
    expect(openTasks.compareDocumentPosition(side) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('BPA146_theHoursSummaryHasZerosWhenNothingIsBooked', async () => {
    open(withSummary({ earnedManhours: null }, {}), 'ppc-team');
    // no lines: the Approved and Waiting tiles read 0.00, the Earned tile the dash of an empty cell
    cleanup();
    open({ ...withSummary({ earnedManhours: null }), hours: { lines: [], totalHours: 0 } });
    const tiles = await screen.findByRole('region', { name: 'Hours summary' });
    const tile = (label: string) => within(tiles).getByText(label).closest('.hours-tile')?.textContent;
    expect(tile('Approved actual')).toContain('0.00');
    expect(tile('Waiting for approval')).toContain('0.00');
    expect(tile('Earned')).toContain('–');
  });

  it('BPA148_anInProgressWorkPackShowsTheHourJournalLinesAndTheTimeSheetsWithBookedAndApprovedHours', async () => {
    const workers = [
      {
        badgeNo: 'E1',
        workerName: 'A. Rahman',
        role: 'Fitter',
        designation: 'Grade 3',
        estimatedHours: 20,
        hoursLoadedNotRemoved: false,
      },
      {
        badgeNo: 'E2',
        workerName: 'K. Khan',
        role: 'Welder',
        designation: 'Grade 2',
        estimatedHours: 20,
        hoursLoadedNotRemoved: false,
      },
    ];
    open({ ...DETAIL, workers });
    const journal = await screen.findByRole('table', { name: 'Hour Journal lines table' });
    const e1 = within(journal).getByText('E1').closest('tr') as HTMLElement;
    expect(
      within(e1)
        .getAllByRole('cell')
        .map((x) => x.textContent),
    ).toEqual(['E1', 'A. Rahman', 'Fitter', 'Grade 3', '14.50 h', '14.50 h']);
    const e2 = within(journal).getByText('E2').closest('tr') as HTMLElement;
    // booked is the Submitted 4 and the Draft 2; nothing of E2 is approved yet
    expect(
      within(e2)
        .getAllByRole('cell')
        .map((x) => x.textContent),
    ).toEqual(['E2', 'K. Khan', 'Welder', 'Grade 2', '6 h', '0 h']);
    const sheets = screen.getByRole('table', { name: 'Time sheets table' });
    expect(within(sheets).getByText('Waiting for approval · Timekeeper')).toBeInTheDocument();
    expect(within(sheets).getByText('Booked')).toBeInTheDocument();
    const phases = screen.getByRole('table', { name: 'Phases' });
    expect(
      within(within(phases).getByText('Cutting').closest('tr') as HTMLElement)
        .getAllByRole('cell')
        .map((x) => x.textContent),
    ).toEqual(['Cutting', '80 h', '24 h', '14.50 h']); // earned = 30 % of 80
  });

  it('BPA148_aWorkPackThatIsNotInProgressHasNoHourJournalBlock', async () => {
    open(withSummary({ status: 'Released' }));
    await screen.findByRole('region', { name: 'Hours summary' });
    expect(screen.queryByRole('table', { name: 'Hour Journal lines table' })).toBeNull();
  });

  it('BPA146_theSummaryIsACardOfFactsInAGridWithTheStageAcrossTheWidth', async () => {
    open();
    const summary = await screen.findByRole('region', { name: 'Work Pack summary' });
    expect(summary).toHaveClass('detail-card');
    const facts = summary.querySelector('dl') as HTMLElement;
    expect(facts).toHaveClass('detail-facts');
    expect(facts).not.toHaveClass('context-panel'); // the old class drew the facts as one stacked column
    const fact = (term: string) => within(summary).getByText(term, { selector: 'dt' }).closest('.detail-fact') as HTMLElement;
    expect(fact('Stage')).toHaveClass('detail-fact--wide');
    expect(within(fact('Status')).getByText('In Progress', { selector: 'dd' })).toBeInTheDocument();
    expect(fact('Planned')).not.toHaveClass('detail-fact--wide');
    expect(facts.querySelectorAll('.detail-fact').length).toBe(facts.querySelectorAll('dt').length); // every term has its own fact box
  });

  it('BPA146_theTabsAndTheirPanelShareOneCard', async () => {
    open();
    const list = await screen.findByRole('tablist', { name: 'Work Pack sections' });
    const card = list.closest('.detail-card') as HTMLElement;
    expect(card).not.toBeNull();
    expect(within(card).getByRole('tabpanel')).toBeInTheDocument();
  });

  it('BPA146_theOpenTasksPanelIsACardBesideTheMainColumn', async () => {
    open();
    const aside = await screen.findByRole('complementary', { name: 'Open tasks' });
    expect(aside).toHaveClass('open-tasks');
    expect(aside.closest('.work-pack-detail__body')).not.toBeNull();
  });

  it('BPA146_theStoriesTabsAndHistoryStay', async () => {
    open();
    await screen.findByRole('region', { name: 'Work Pack summary' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Overview',
      'Workers',
      'Hours',
      'Progress',
      'History',
      'Chat',
    ]); // BPA-147 checkpoint 4 added the Chat tab (changed on purpose, Build Lead decision 4 Dec 2026)
  });
});

describe('BPA-146 the phone layout (390 px) is in the stylesheet', () => {
  const css = readFileSync('src/styles/global.css', 'utf8').replace(/\r\n/g, '\n');
  const phone = css
    .split('@media (max-width: 640px) {')
    .slice(1)
    .map((chunk) => chunk.slice(0, chunk.indexOf('\n}\n') + 3))
    .join('\n');

  it.each(['.work-pack-detail__body', '.tabs', '.hours-summary'])('BPA146_phone_%s', (selector) => {
    expect(phone).toContain(selector);
  });

  const rule = (selector: string) => {
    const start = css.indexOf(`
${selector} {`);
    return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
  };

  it('BPA146_theFactsAreAGridOfBoxesAndTheStageSpansTheRow', () => {
    expect(rule('.detail-facts')).toMatch(/display: grid/);
    expect(rule('.detail-facts')).toContain('grid-template-columns: repeat(auto-fit');
    expect(rule('.detail-fact--wide')).toContain('grid-column: 1 / -1');
    expect(rule('.detail-card')).toMatch(/border-radius: 12px/);
  });

  it('BPA146_theLifecycleCurrentStepIsFilledInThePrimaryBlue', () => {
    expect(rule('.lifecycle__step--current')).toMatch(/background: var\(--primary-dark\)/);
    expect(rule('.lifecycle__step--current')).toMatch(/color: #ffffff/);
    expect(rule('.lifecycle__step--done')).toMatch(/background: #e8f5ee/);
  });

  it('BPA146_theTabsHaveAnUnderlineAndTheSelectedTabIsMarked', () => {
    expect(rule(".work-pack-detail .tabs [role='tab'][aria-selected='true']")).toMatch(
      /border-bottom: 3px solid var\(--primary\)/,
    );
  });

  it('BPA146_theTablesOfTheDetailUseTheListTableLook', () => {
    expect(rule('.work-pack-detail .sign-table th')).toMatch(/background: var\(--surface-subtle\)/);
    expect(rule('.work-pack-detail .sign-table')).toMatch(/width: 100%/);
  });

  it('BPA146_theOpenTasksPanelIsACard', () => {
    expect(rule('.open-tasks')).toMatch(/border-radius: 12px/);
  });
});
