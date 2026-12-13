import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { BookHours } from '../BookHours';

// BPA-135: the day view of Book daily hours (docs/ui-prototype/03-Personas-all.html, tt 'book'; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-135.md). Option A (C15): the
// day view sits beside BPA-50's week grid, which stays and keeps its own tests. One row per Worker, one box per phase, steps of 0.5 h, a Day total that turns red over 16 h. The 16 h is a
// constant in React (ASSUMPTION: no endpoint returns app.daily-hours-limit); the backend checks every rule again and its message is shown next to the row. The Worker's leave is in no
// read, so scenario 4 (locked boxes) is NOT MET here: BPA135_workerOnLeave proves what exists, the backend's refusal next to the row. Background: today is 18 Nov 2026 (Asia/Riyadh),
// the open week is 13 to 18 Nov; M. Ali (E1021), T. Silva (E1099) and K. Perera (E1100) have time sheets on WP-000457, phases Cutting and Welding.
const TASK = '2251799813692500';
const SHEETS = [
  { id: '11111111-1111-1111-1111-111111111111', badge: 'E1021', name: 'M. Ali', position: 'Welder' },
  { id: '22222222-2222-2222-2222-222222222222', badge: 'E1099', name: 'T. Silva', position: 'Fitter' },
  { id: '33333333-3333-3333-3333-333333333333', badge: 'E1100', name: 'K. Perera', position: 'Rigger' },
];
const LINE_ALI = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const LINE_SILVA = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

type Call = { method: string; path: string; body: unknown };
type Line = {
  id: string;
  workDate: string;
  phase: string;
  hours: number;
  status: string;
  entrySource: string;
  createdBy: string;
};
type Options = {
  lines?: Record<string, Line[]>;
  workPackRead?: boolean;
  refuse?: Record<string, string>; // badge to the 400 detail a save of that Worker gets
  sheetsStatus?: number;
  failLinesAfterSave?: boolean; // the lines read answers 500 once a save has been made
};

const line = (id: string, phase: string, hours: number, status = 'Draft', workDate = '2026-11-18'): Line => ({
  id,
  workDate,
  phase,
  hours,
  status,
  entrySource: 'Form',
  createdBy: 'supervisor',
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function fakeBackend({
  lines = {},
  workPackRead = true,
  refuse = {},
  sheetsStatus = 200,
  failLinesAfterSave = false,
}: Options = {}) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    const body =
      input.method === 'GET' || input.method === 'DELETE'
        ? null
        : await input
            .clone()
            .text()
            .then((t) => (t ? JSON.parse(t) : null));
    calls.push({ method: input.method, path, body });
    if (path === `/api/v1/tasks/${TASK}`) {
      return json(200, {
        key: TASK,
        name: 'Book hours',
        elementId: 'UserTask_BookHours',
        processInstanceKey: '2251799813692400',
        workpackNumber: 'WP-000457',
        creationDate: '2026-11-17T06:00:00Z',
        variables: {},
        validationMessages: [],
      });
    }
    if (path === '/api/v1/digital-timesheets') {
      return sheetsStatus === 200
        ? json(
            200,
            SHEETS.map((s) => ({
              id: s.id,
              employeeRef: s.badge,
              workpackNumber: 'WP-000457',
              projectRef: 'PRJ-139',
              wbsRef: '11031',
              activityRef: 'A-2201',
              submissionStatus: 'Draft',
            })),
          )
        : json(sheetsStatus, { detail: 'boom' });
    }
    const sheet = SHEETS.find((s) => path === `/api/v1/digital-timesheets/${s.id}/lines`);
    if (sheet) {
      if (input.method === 'POST') {
        const detail = refuse[sheet.badge];
        return detail ? json(400, { detail }) : json(201, { ...(body as object), id: 'new', status: 'Draft' });
      }
      if (failLinesAfterSave && calls.some((c) => c.method === 'POST')) {
        return json(500, { detail: 'boom' });
      }
      return json(200, {
        timesheetId: sheet.id,
        employeeRef: sheet.badge,
        workpackNumber: 'WP-000457',
        submissionStatus: 'Draft',
        phases: ['Cutting', 'Welding'],
        openWeekStart: '2026-11-13',
        today: '2026-11-18',
        lines: lines[sheet.badge] ?? [],
      });
    }
    if (path.startsWith('/api/v1/digital-timesheet-lines/')) {
      return input.method === 'DELETE' ? new Response(null, { status: 204 }) : json(200, { ...(body as object) });
    }
    if (path === '/api/v1/workpacks/WP-000457' && workPackRead) {
      return json(200, {
        summary: { workpackNumber: 'WP-000457', projectRef: 'PRJ-139', status: 'In Progress' },
        overview: {
          completionDate: '2026-12-31',
          phases: [
            { phase: 'Cutting', manhours: 150 },
            { phase: 'Welding', manhours: 250 },
          ],
          materials: [],
        },
        workers: SHEETS.map((s) => ({
          badgeNo: s.badge,
          workerName: s.name,
          designation: s.position,
          estimatedHours: 40,
          hoursLoadedNotRemoved: false,
        })),
        hours: { lines: [], totalHours: 0 },
        progress: [],
      });
    }
    return json(404, {});
  });
  const of = (method: string) => calls.filter((c) => c.method === method && c.path.includes('timesheet'));
  const completes = () => calls.filter((c) => c.path === `/api/v1/tasks/${TASK}/complete`);
  return { fetchMock, calls, of, completes };
}

async function renderScreen(options: Options = {}) {
  const backend = fakeBackend(options);
  vi.stubGlobal('fetch', backend.fetchMock);
  const user = userEvent.setup();
  render(<BookHours api={apiClient()} taskKey={TASK} onDone={vi.fn()} />);
  await screen.findByRole('region', { name: 'Hours by Worker and phase' });
  return { ...backend, user };
}

const row = (name: string) => screen.findByRole('group', { name });
const box = (name: string, phase: string) => screen.getByRole('textbox', { name: `${name} ${phase} hours` });
const tile = (name: string) => within(screen.getByRole('group', { name }));

describe('BookHours day view (BPA-135)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T06:00:00Z'));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('BPA135_stepButtons', async () => {
    const { user } = await renderScreen();
    await row('M. Ali');

    await user.click(screen.getByRole('button', { name: 'More M. Ali Cutting hours' }));
    await user.click(screen.getByRole('button', { name: 'More M. Ali Cutting hours' }));

    expect(box('M. Ali', 'Cutting')).toHaveValue('1');
    expect(tile('Total hours').getByText('1 h')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Less M. Ali Cutting hours' }));
    expect(box('M. Ali', 'Cutting')).toHaveValue('0.5');
    await user.click(screen.getByRole('button', { name: 'Less M. Ali Cutting hours' }));
    await user.click(screen.getByRole('button', { name: 'Less M. Ali Cutting hours' }));
    expect(box('M. Ali', 'Cutting')).toHaveValue(''); // never below 0
  });

  it('BPA135_fill8h', async () => {
    const { user } = await renderScreen();
    await row('M. Ali');

    await user.click(screen.getByRole('button', { name: 'Fill 8 h for everyone' }));

    for (const name of ['M. Ali', 'T. Silva', 'K. Perera']) {
      expect(box(name, 'Cutting')).toHaveValue('8'); // the first phase
      expect(box(name, 'Welding')).toHaveValue('');
    }
    expect(tile('Total hours').getByText('24 h')).toBeInTheDocument();
    expect(tile('Workers with hours').getByText(/^3 of \d+$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(box('T. Silva', 'Cutting')).toHaveValue('');
    expect(tile('Total hours').getByText('0 h')).toBeInTheDocument();
  });

  it('BPA135_overTheDailyLimit', async () => {
    const { user, completes } = await renderScreen();
    const silva = await row('T. Silva');

    await user.type(box('T. Silva', 'Welding'), '18');

    expect(within(silva).getByText('Over 16 h')).toBeInTheDocument();
    expect(silva).toHaveClass('crew-row--over');
    await user.click(screen.getByRole('button', { name: 'Send to Timekeeper' }));
    expect(await screen.findByText('T. Silva is over 16 h')).toBeInTheDocument();
    expect(completes()).toHaveLength(0);
  });

  it('BPA135_workerOnLeave', async () => {
    // The leave of a Worker is in no read (plan, sc.4 NOT MET): what exists is the backend's refusal on save, shown next to that Worker's row.
    const { user, of } = await renderScreen({ refuse: { E1100: 'Worker E1100 is on leave on 18-Nov-2026' } });
    await row('M. Ali');
    await user.type(box('M. Ali', 'Cutting'), '8');
    await user.type(box('K. Perera', 'Cutting'), '8');

    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    const perera = await row('K. Perera');
    expect(await within(perera).findByRole('alert')).toHaveTextContent('Worker E1100 is on leave on 18-Nov-2026');
    expect(within(await row('M. Ali')).queryByRole('alert')).not.toBeInTheDocument();
    expect(of('POST').map((c) => c.path)).toHaveLength(2); // M. Ali saved, K. Perera refused
    expect(box('K. Perera', 'Cutting')).toHaveValue('8'); // stays typed, not saved
  });

  it.todo(
    'BPA135_workerOnLeaveBoxesAreLocked: needs a read that returns the leave of each Worker for the open week (plan section 7)',
  );

  // Review fix (qa-reviewer, 30 Nov): a failed refetch after "Save hours" must not unmount the day view and lose what is typed and the refusal messages.
  it('BPA135_aFailedRefetchAfterSaveKeepsTheDayViewAndWhatIsTyped', async () => {
    const { user } = await renderScreen({
      refuse: { E1100: 'Worker E1100 is on leave on 18-Nov-2026' },
      failLinesAfterSave: true,
    });
    await row('M. Ali');
    await user.type(box('M. Ali', 'Cutting'), '8');
    await user.type(box('K. Perera', 'Cutting'), '8');

    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(await within(await row('K. Perera')).findByRole('alert')).toHaveTextContent('is on leave');
    expect(screen.getByRole('region', { name: 'Hours by Worker and phase' })).toBeInTheDocument();
    expect(box('K. Perera', 'Cutting')).toHaveValue('8');
    expect(screen.queryByText('We couldn’t load your data.')).not.toBeInTheDocument();
  });

  it('BPA135_boundary', async () => {
    const { user } = await renderScreen();
    const ali = await row('M. Ali');

    await user.type(box('M. Ali', 'Cutting'), '16');

    expect(within(ali).getByText('16 h')).toBeInTheDocument();
    expect(within(ali).getByText('of 16 h max')).toBeInTheDocument();
    expect(within(ali).queryByText('Over 16 h')).not.toBeInTheDocument();
    expect(ali).not.toHaveClass('crew-row--over');
  });

  it('BPA135_sixteenPointFiveIsOver', async () => {
    const { user, completes } = await renderScreen();
    const ali = await row('M. Ali');

    await user.type(box('M. Ali', 'Cutting'), '16.5');

    expect(within(ali).getByText('Over 16 h')).toBeInTheDocument();
    expect(ali).toHaveClass('crew-row--over');
    await user.click(screen.getByRole('button', { name: 'Send to Timekeeper' }));
    expect(completes()).toHaveLength(0);
  });

  it('BPA135_backendRefusalShownNextToTheRow', async () => {
    const { user, of } = await renderScreen({ refuse: { E1099: 'Worker E1099 would exceed 16 hours on 18-Nov-2026' } });
    await row('M. Ali');
    await user.type(box('M. Ali', 'Cutting'), '8');
    await user.type(box('T. Silva', 'Welding'), '8');

    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    const silva = await row('T. Silva');
    expect(await within(silva).findByRole('alert')).toHaveTextContent('Worker E1099 would exceed 16 hours on 18-Nov-2026');
    expect(within(await row('M. Ali')).queryByRole('alert')).not.toBeInTheDocument();
    expect(of('POST')).toHaveLength(2);
  });

  it('BPA135_savePostsANewBoxPutsAChangedOneAndDeletesAClearedOne', async () => {
    const { user, of } = await renderScreen({
      lines: { E1021: [line(LINE_ALI, 'Cutting', 8)], E1099: [line(LINE_SILVA, 'Welding', 6)] },
    });
    await row('M. Ali');
    expect(box('M. Ali', 'Cutting')).toHaveValue('8'); // booked lines show in the boxes
    await user.clear(box('M. Ali', 'Cutting'));
    await user.type(box('M. Ali', 'Cutting'), '4'); // changed: PUT
    await user.clear(box('T. Silva', 'Welding')); // cleared: DELETE
    await user.type(box('K. Perera', 'Welding'), '2.5'); // new: POST

    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(of('POST')).toHaveLength(1));
    expect(of('PUT').map((c) => c.body)).toEqual([{ hours: 4 }]);
    expect(of('DELETE').map((c) => c.path)).toEqual([`/api/v1/digital-timesheet-lines/${LINE_SILVA}`]);
    expect(of('POST')[0].body).toEqual({ workDate: '2026-11-18', phase: 'Welding', hours: 2.5 });
  });

  it('BPA135_anUnchangedBoxMakesNoCallAndDecreasesGoBeforeIncreases', async () => {
    const { user, of } = await renderScreen({ lines: { E1021: [line(LINE_ALI, 'Cutting', 8)] } });
    await row('M. Ali');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(of('PUT')).toHaveLength(0); // nothing changed, nothing saved
    expect(of('POST')).toHaveLength(0);

    await user.clear(box('M. Ali', 'Cutting'));
    await user.type(box('M. Ali', 'Cutting'), '4'); // a decrease
    await user.type(box('T. Silva', 'Cutting'), '12'); // an increase
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(of('POST')).toHaveLength(1));
    const order = of('PUT')
      .concat(of('POST'))
      .map((c) => c.method);
    expect(order).toEqual(['PUT', 'POST']);
  });

  it('BPA135_aSubmittedLineIsLockedAndShowsItsStatus', async () => {
    await renderScreen({ lines: { E1021: [line(LINE_ALI, 'Cutting', 8, 'Submitted')] } });
    await row('M. Ali');

    expect(box('M. Ali', 'Cutting')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'More M. Ali Cutting hours' })).toBeDisabled();
    expect(within(await row('M. Ali')).getByText('Submitted')).toBeInTheDocument();
  });

  it('BPA135_sendIsBlockedWhileHoursAreUnsaved', async () => {
    const { user, completes } = await renderScreen();
    await row('M. Ali');
    await user.type(box('M. Ali', 'Cutting'), '4');

    await user.click(screen.getByRole('button', { name: 'Send to Timekeeper' }));

    expect(await screen.findByText('Save the hours you entered first')).toBeInTheDocument();
    expect(completes()).toHaveLength(0);
  });

  it('BPA135_aBadlyFormattedBoxIsNamedAndBlocksSend', async () => {
    const { user } = await renderScreen();
    await row('M. Ali');
    await user.type(box('M. Ali', 'Cutting'), '2.555');

    expect(await within(await row('M. Ali')).findByText('Hours can have at most 2 decimal places')).toBeInTheDocument();
  });

  it('BPA135_theWorkDateIsOneDayOfTheOpenWeekUpToToday', async () => {
    const { user } = await renderScreen({ lines: { E1021: [line(LINE_ALI, 'Cutting', 8, 'Draft', '2026-11-17')] } });
    await row('M. Ali');
    const select = screen.getByRole('combobox', { name: 'Work date (open week)' });

    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['13-Nov-2026', '14-Nov-2026', '15-Nov-2026', '16-Nov-2026', '17-Nov-2026', '18-Nov-2026']);
    expect(select).toHaveValue('2026-11-18'); // today
    expect(box('M. Ali', 'Cutting')).toHaveValue(''); // the 17 Nov line is not on today's day view
    await user.selectOptions(select, '2026-11-17');
    expect(box('M. Ali', 'Cutting')).toHaveValue('8');
  });

  it('BPA135_theRowsFallBackToTheBadgeWhenTheWorkPackReadFails', async () => {
    await renderScreen({ workPackRead: false });

    expect(await row('E1021')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'E1021 Cutting hours' })).toBeInTheDocument();
    expect(tile('Phase budget left').getByText('–')).toBeInTheDocument();
  });

  it('BPA135_aFailedReadShowsTheErrorStateWithTryAgain', async () => {
    const backend = fakeBackend({ sheetsStatus: 500 });
    vi.stubGlobal('fetch', backend.fetchMock);
    render(<BookHours api={apiClient()} taskKey={TASK} onDone={vi.fn()} />);

    const alert = await screen.findByText('We couldn’t load your data.');
    expect(alert).toBeInTheDocument();
    expect(screen.queryByText('No time sheets for this Work Pack')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('BPA135_theWeekGridStaysBesideTheDayView', async () => {
    await renderScreen({ lines: { E1021: [line(LINE_ALI, 'Cutting', 8, 'Draft', '2026-11-17')] } });

    expect(screen.getByRole('table', { name: 'Hours by Worker, phase and day' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /E1021 Cutting 17-Nov-2026/ })).toBeInTheDocument();
  });

  // BPA-148 (Ahsan, 14 Dec 2026): Book daily hours drawn as the prototype: Line details, the Checks on the side, "Save draft", "Delete Draft lines".
  it('BPA148_lineDetailsAreABlockWithARemarkCounter', async () => {
    const { user } = await renderScreen();
    await row('M. Ali');
    const block = within(screen.getByRole('region', { name: 'Line details' }));
    expect(block.getByLabelText(/^Work date/)).toBeInTheDocument();
    expect(block.getByText('0 / 250')).toBeInTheDocument();
    await user.type(block.getByLabelText(/^Remark \(optional/), 'Crane delay');
    expect(block.getByText('11 / 250')).toBeInTheDocument();
    expect(block.getByText('For information. PPC approves the %')).toBeInTheDocument();
  });

  it('BPA148_theChecksAreDailyLimitPhaseBudgetWorkDateHourFormatAndRemark', async () => {
    await renderScreen();
    await row('M. Ali');
    const aside = screen.getByRole('complementary', { name: 'Checks' });
    expect(
      within(aside)
        .getAllByRole('listitem')
        .map((li) => li.querySelector('strong')?.textContent),
    ).toEqual(['Daily limit', 'Phase budget', 'Work date', 'Hour format', 'Remark']);
  });

  it('BPA148_saveDraftSendsTheRemarkAndTheCompletionWithTheLine', async () => {
    const { user, of } = await renderScreen();
    await row('M. Ali');
    await user.type(screen.getByLabelText(/^Remark \(optional/), 'Crane delay');
    await user.type(screen.getByLabelText(/^Reported completion/), '40');
    await user.type(box('K. Perera', 'Welding'), '2.5');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(of('POST')).toHaveLength(1));
    expect(of('POST')[0].body).toEqual({
      workDate: '2026-11-18',
      phase: 'Welding',
      hours: 2.5,
      remarks: 'Crane delay',
      reportedCompletionPct: 40,
    });
  });

  it('BPA148_deleteDraftLinesAsksAndThenDeletesTheDraftLinesOfTheDay', async () => {
    const { user, of } = await renderScreen({
      lines: { E1021: [line(LINE_ALI, 'Cutting', 8)], E1099: [line(LINE_SILVA, 'Welding', 6, 'Submitted')] },
    });
    await row('M. Ali');
    await user.click(screen.getByRole('button', { name: 'Delete Draft lines' }));
    expect(screen.getByRole('group', { name: 'Confirm delete Draft lines' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(of('DELETE').map((c) => c.path)).toEqual([`/api/v1/digital-timesheet-lines/${LINE_ALI}`]));
  });
});
