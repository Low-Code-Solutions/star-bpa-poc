import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// the download hands the blob to the browser (saveBlob); the test records the file name instead of making a link
const saved = vi.hoisted(() => ({ names: [] as string[] }));
vi.mock('@/utils/download', () => ({ saveBlob: (_blob: Blob, name: string) => saved.names.push(name) }));

// BPA-148 (Ahsan, 17 Dec 2026; the PPC Team's "Hour Journal" and "FMS files" of docs/ui-prototype/03-Personas-all.html): the two pills beside the search box of the Man-hours page, and the two pages
// behind them. Not in a Jira story. The reads are stubbed fetches.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const JOURNALS = [
  {
    workpackNumber: 'WP-000012',
    projectRef: 'PRJ-139',
    estimatedManhours: 400,
    locked: true,
    lineCount: 4,
    status: 'In Progress',
  },
  { workpackNumber: 'WP-000009', projectRef: 'PRJ-139', estimatedManhours: 160.5, locked: false, lineCount: 0, status: 'Draft' },
];

const FILES = [
  {
    id: 'f-47',
    weekEnding: '2026-11-19',
    periodMonth: '2026-11-01',
    rowCount: 12,
    approvedHours: 2140,
    generatedAt: '2026-11-19T21:00:00Z',
  },
  {
    id: 'f-46',
    weekEnding: '2026-11-12',
    periodMonth: '2026-11-01',
    rowCount: 30,
    approvedHours: 9860,
    generatedAt: '2026-11-12T21:00:00Z',
    sentBy: 'ppc-team',
    sentAt: '2026-11-13T05:00:00Z',
    completionReport: { fileName: 'wk46.xlsx', receivedAt: '2026-11-14T05:00:00Z', rowsRead: 20, rowsNotRead: 3 },
  },
  {
    id: 'f-45',
    weekEnding: '2026-11-05',
    periodMonth: '2026-11-01',
    rowCount: 28,
    generatedAt: '2026-11-05T21:00:00Z',
    rejectedAt: '2026-11-06T05:00:00Z',
    rejectedReason: 'Badge E10409 unknown',
  },
];

const TASKS = [
  {
    key: 't-send',
    name: 'Send hours to FMS',
    elementId: 'UserTask_SendHoursToFms',
    processInstanceKey: '1',
    creationDate: '2026-11-19T21:00:00Z',
    weekEnding: '2026-11-19',
  },
  {
    key: 't-up',
    name: 'Upload FMS completion report',
    elementId: 'UserTask_UploadCompletionReport',
    processInstanceKey: '2',
    creationDate: '2026-11-14T05:00:00Z',
    weekEnding: '2026-11-12',
  },
];

let downloads: string[] = [];

function open(group: string, path: string, opts: { tasks?: unknown[]; files?: unknown[] } = {}) {
  downloads = [];
  saved.names = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') {
        return json(200, { username: group, groups: [group] });
      }
      if (p === '/api/v1/business-date') {
        return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
      }
      if (p === '/api/v1/me/projects') {
        return json(200, [{ projectRef: 'PRJ-139' }]);
      }
      if (p === '/api/v1/hour-journals') {
        return json(200, JOURNALS);
      }
      if (p === '/api/v1/fms-hours-exports') {
        return json(200, opts.files ?? FILES);
      }
      if (p.startsWith('/api/v1/fms-hours-exports/') && p.endsWith('/file')) {
        downloads.push(p);
        return new Response(new Blob(['x']), { status: 200, headers: { 'Content-Type': 'application/octet-stream' } });
      }
      if (p === '/api/v1/tasks') {
        return json(200, opts.tasks ?? TASKS);
      }
      if (p === '/api/v1/me/dashboard/work-pack-hours') {
        return json(200, { from: '2026-11-13', to: '2026-11-19', rows: [] });
      }
      if (p === '/api/v1/workpacks') {
        return json(200, [
          { workpackNumber: 'WP-000012', projectRef: 'PRJ-139', projectName: 'Deck module 139', status: 'In Progress' },
        ]);
      }
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
}

describe('BPA-148 Hour Journal and FMS files (PPC Team)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA148_thePpcTeamSeesTheHourJournalAndFmsFilesPillsOnTheManHoursPage', async () => {
    open('ppc-team', '/man-hours');
    const table = await screen.findByRole('region', { name: 'Work Pack hours' });
    expect(within(table).getByRole('link', { name: 'Hour Journal' })).toHaveAttribute('href', '/man-hours/hour-journal');
    expect(within(table).getByRole('link', { name: 'FMS files' })).toHaveAttribute('href', '/man-hours/fms-files');

    cleanup();
    open('production-planner', '/man-hours');
    const other = await screen.findByRole('region', { name: 'Work Pack hours' });
    expect(within(other).queryByRole('link', { name: 'Hour Journal' })).not.toBeInTheDocument();
    expect(within(other).queryByRole('link', { name: 'FMS files' })).not.toBeInTheDocument();
  });

  it('BPA148_theHourJournalListsAWorkPackPerRowWithHeaderLinesAndStatus', async () => {
    open('ppc-team', '/man-hours/hour-journal');
    const table = await screen.findByRole('table', { name: 'Hour Journal' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent)
        .slice(0, 6),
    ).toEqual(['Work Pack', 'Project', 'Estimated', 'Header', 'Lines', 'Status']);
    const locked = within(table).getByText('WP-000012').closest('tr') as HTMLElement;
    expect(within(locked).getByText('Deck module 139')).toBeInTheDocument();
    expect(within(locked).getByText('400 h')).toBeInTheDocument();
    expect(within(locked).getByText('Locked at release')).toBeInTheDocument();
    expect(within(locked).getByText('4 Workers')).toBeInTheDocument();
    expect(within(locked).getByRole('link', { name: 'Open WP-000012' })).toHaveAttribute('href', '/workpacks/WP-000012');
    const open_ = within(table).getByText('WP-000009').closest('tr') as HTMLElement;
    expect(within(open_).getByText('Open · follows corrections')).toBeInTheDocument();
    expect(within(open_).getByText('—')).toBeInTheDocument(); // no Lines yet
  });

  it('BPA148_theFmsFilesListShowsTheWeekTheHoursTheHandOffAndTheCompletionReport', async () => {
    open('ppc-team', '/man-hours/fms-files');
    const table = await screen.findByRole('table', { name: 'FMS files' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent)
        .slice(0, 5),
    ).toEqual(['Week', 'Approved hours', 'FMS timesheet file', 'Hand-off', 'Completion report']);
    const w47 = within(table).getByText('Week 47').closest('tr') as HTMLElement;
    expect(within(w47).getByText('2,140 h')).toBeInTheDocument();
    expect(within(w47).getByText('To record')).toBeInTheDocument();
    expect(within(w47).getByText('Created at cut-off')).toBeInTheDocument(); // not handed off yet
    expect(within(table).getAllByText('Downloaded')).toHaveLength(2); // handed to FMS (sent or rejected), so downloaded (ASSUMPTION)
    expect(within(w47).getByText('—')).toBeInTheDocument();
    const w46 = within(table).getByText('Week 46').closest('tr') as HTMLElement;
    expect(within(w46).getByText('Sent by ppc-team')).toBeInTheDocument();
    expect(within(w46).getByText('Uploaded · 3 rows not read')).toBeInTheDocument();
    const w45 = within(table).getByText('Week 45').closest('tr') as HTMLElement;
    expect(within(w45).getByText(/Rejected by FMS · Badge E10409 unknown/)).toBeInTheDocument();
    expect(within(w45).getByText('–')).toBeInTheDocument(); // a rejected file has no approved hours
  });

  it('BPA148_eachFmsRowHasOneIconActionAndTheSearchFiltersTheWeeks', async () => {
    open('ppc-team', '/man-hours/fms-files');
    const user = userEvent.setup();
    const table = await screen.findByRole('table', { name: 'FMS files' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getAllByRole('button').length)).toEqual([1, 1, 1]); // one icon a row, no text buttons
    expect(within(table).queryByText('Download file')).not.toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: 'Search weeks' });
    expect(search.parentElement).toContainElement(screen.getByRole('button', { name: 'Upload completion report' })); // the pill sits beside the search box
    await user.type(search, 'week 46');
    expect(within(table).queryByText('Week 47')).not.toBeInTheDocument();
    expect(within(table).getByText('Week 46')).toBeInTheDocument();
  });

  it('BPA148_recordHandOffAndUploadAgainOpenTheTaskOfThatWeekAndDownloadGivesTheFile', async () => {
    open('ppc-team', '/man-hours/fms-files');
    const user = userEvent.setup();
    const table = await screen.findByRole('table', { name: 'FMS files' });
    const w47 = within(table).getByText('Week 47').closest('tr') as HTMLElement;
    const w46 = within(table).getByText('Week 46').closest('tr') as HTMLElement;
    const w45 = within(table).getByText('Week 45').closest('tr') as HTMLElement;
    expect(within(w47).getByRole('button', { name: 'Record hand-off' })).toBeInTheDocument();
    expect(within(w46).getByRole('button', { name: 'Upload again' })).toBeInTheDocument();
    expect(within(w45).queryByRole('button', { name: 'Record hand-off' })).not.toBeInTheDocument();
    expect(within(w45).queryByRole('button', { name: 'Upload again' })).not.toBeInTheDocument();

    // a row with nothing to record or upload again gives the download; Week 46 has its upload again, so the Week 45 row downloads
    await user.click(within(w45).getByRole('button', { name: 'Download file' }));
    await waitFor(() => expect(downloads).toEqual(['/api/v1/fms-hours-exports/f-45/file']));
    await waitFor(() => expect(saved.names).toEqual(['fms-hours-2026-11-05-2026-11.xlsx'])); // the file name the backend gives it

    await user.click(within(w47).getByRole('button', { name: 'Record hand-off' }));
    await waitFor(() => expect(window.location.pathname).toBe('/tasks'));
  });

  it('BPA148_theUploadCompletionReportPillIsDisabledWithNoOpenUploadTask', async () => {
    open('ppc-team', '/man-hours/fms-files', { tasks: [] });
    const pill = await screen.findByRole('button', { name: 'Upload completion report' });
    expect(pill).toBeDisabled();

    cleanup();
    open('ppc-team', '/man-hours/fms-files');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Upload completion report' })).toBeEnabled());
  });

  it('BPA148_anotherPersonaCannotOpenTheTwoPages', async () => {
    open('time-method-analyst', '/man-hours/hour-journal');
    expect(await screen.findByText(/don.t have access/i)).toBeInTheDocument();
    cleanup();
    open('production-planner', '/man-hours/fms-files');
    expect(await screen.findByText(/don.t have access/i)).toBeInTheDocument();
  });
});
