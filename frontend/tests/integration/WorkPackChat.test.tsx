import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { setStreamBackoff } from '@/features/live';

// BPA-147 checkpoint 4 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-147.md, sections 1.5 and 3): the Chat tab of the Work Pack detail. Built on the Build Lead's decision (4 Dec 2026) without
// the Product Owner's approval; the prototype has no chat screen, so the layout, the texts ("No messages yet", the counter, "Try again") and the 2000-character limit are ASSUMPTIONs of the plan. The server is
// a fetch stub and a faked EventSource; messages are shown as text only, never as HTML.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  url: string;
  readyState = 0;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  listeners: Record<string, Array<(e: { data: string; lastEventId: string }) => void>> = {};
  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }
  addEventListener(name: string, fn: (e: { data: string; lastEventId: string }) => void) {
    (this.listeners[name] ??= []).push(fn);
  }
  removeEventListener() {}
  close() {
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  emit(name: string, data: unknown, id = '1') {
    (this.listeners[name] ?? []).forEach((fn) => fn({ data: JSON.stringify(data), lastEventId: id }));
  }
  fail() {
    this.readyState = 2;
    this.onerror?.();
  }
}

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

type Msg = { id: string; threadId: string; seq: number; sender: string; body: string; sentAt: string };
const THREAD = '11111111-1111-4111-8111-111111111111';
const msg = (seq: number, sender: string, body: string): Msg => ({
  id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
  threadId: THREAD,
  seq,
  sender,
  body,
  sentAt: `2026-12-04T0${seq}:15:00Z`,
});

let stored: Msg[] = [];
let chatStatus = 200;
let sendStatus: number[] = [];
let sends: Array<{ body: string; clientRef?: string }> = [];
let reads: Array<{ threadId: string; upToSeq: number }> = [];
let chatGets: string[] = [];
let chatGate: Promise<void> | null = null;
let peopleStatus = 200;
const PEOPLE = ['time-method-analyst', 'project-engineer', 'production-planner', 'production-team', 'supervisor'].map(
  (username) => ({ username }),
);

function open(group: string, groups: string[] = [group]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const p = url.pathname;
      if (input.method === 'POST') {
        const body = await input
          .clone()
          .json()
          .catch(() => null);
        if (p === '/api/v1/workpacks/WP-001201/chat/messages') {
          sends.push(body);
          const status = sendStatus.shift() ?? 201;
          if (status !== 201) {
            return json(status, {
              status,
              title: 'Error',
              detail: status === 429 ? 'Too many messages; wait a moment' : 'boom',
            });
          }
          const mine = msg(stored.length + 1, group, body.body);
          stored.push(mine);
          return json(201, mine);
        }
        const read = p.match(/^\/api\/v1\/chat\/threads\/([^/]+)\/read$/);
        if (read) {
          reads.push({ threadId: read[1], upToSeq: body.upToSeq });
          return new Response(null, { status: 204 });
        }
        return new Response(null, { status: 204 });
      }
      if (p === '/api/v1/me') return json(200, { username: group, groups });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/me/bell') return json(200, { tasks: 0, messages: 0, total: 0, items: [] });
      if (p === '/api/v1/workpacks') return json(200, [SUMMARY]);
      if (p === '/api/v1/workpacks/WP-001201') return json(200, DETAIL);
      if (p === '/api/v1/workpacks/WP-001201/history') return json(200, { items: [], total: 0 });
      if (p === '/api/v1/workpacks/WP-001201/open-tasks') return json(200, []);
      if (p === '/api/v1/workpacks/WP-001201/chat') {
        chatGets.push(url.search);
        if (chatGate) await chatGate;
        if (chatStatus !== 200) return json(chatStatus, { status: chatStatus, title: 'Error', detail: 'boom' });
        const after = Number(url.searchParams.get('afterSeq') ?? '0');
        const messages = stored.filter((m) => m.seq > after);
        return json(200, { ...(stored.length > 0 ? { threadId: THREAD } : {}), messages, hasMore: false });
      }
      if (p === '/api/v1/chat/people')
        return peopleStatus === 200 ? json(200, PEOPLE) : json(peopleStatus, { status: peopleStatus, title: 'Error' });
      if (p === '/api/v1/tasks') return json(200, []);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/workpacks/WP-001201');
  render(<App />);
  return { user: userEvent.setup() };
}

const chatTab = () => screen.findByRole('tab', { name: 'Chat' });
const stream = () => FakeEventSource.instances[FakeEventSource.instances.length - 1];
const box = () => screen.findByRole('textbox', { name: 'Message' });

describe('BPA-147 the Chat tab of a Work Pack', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    FakeEventSource.instances = [];
    vi.stubGlobal('EventSource', FakeEventSource);
    stored = [];
    chatStatus = 200;
    sendStatus = [];
    sends = [];
    reads = [];
    chatGets = [];
    chatGate = null;
    peopleStatus = 200;
    setStreamBackoff(10, 40);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it.each(['time-method-analyst', 'project-engineer', 'production-planner', 'supervisor', 'project-manager'])(
    'BPA147_theDetailOffersTheChatTabTo_%s',
    async (group) => {
      open(group);
      expect(await chatTab()).toBeInTheDocument();
    },
  );

  it('BPA147_aLeadershipOnlyUserHasNoChatTab', async () => {
    open('leadership');
    await waitFor(() => expect(screen.queryByRole('tab', { name: 'Chat' })).not.toBeInTheDocument());
    expect(screen.queryByRole('tab', { name: 'Overview' })).not.toBeInTheDocument();
  });

  it('BPA147_aWorkPackWithNoMessageSaysNoMessagesYet', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());

    expect(await screen.findByText('No messages yet')).toBeInTheDocument();
    expect(await box()).toBeInTheDocument();
  });

  it('BPA147_messagesShowOldestFirstWithThePersonaNameAndTheDate', async () => {
    stored = [msg(1, 'time-method-analyst', 'Drawing is ready'), msg(2, 'project-engineer', 'Thanks, signing off')];
    const { user } = open('project-engineer');
    await user.click(await chatTab());

    const list = await screen.findByRole('list', { name: 'Messages' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Time & Method Analyst')).toBeInTheDocument();
    expect(within(items[0]).getByText('Drawing is ready')).toBeInTheDocument();
    expect(within(items[0]).getByText(/04-Dec-2026/)).toBeInTheDocument();
    expect(within(items[1]).getByText('Project Engineer')).toBeInTheDocument();
    expect(within(items[1]).getByText('Thanks, signing off')).toBeInTheDocument();
  });

  it('BPA147_aMessageWithHtmlShowsAsTextAndNothingIsRendered', async () => {
    stored = [msg(1, 'supervisor', '<img src=x onerror=alert(1)> <b>bold</b>')];
    const { user } = open('project-engineer');
    await user.click(await chatTab());

    expect(await screen.findByText('<img src=x onerror=alert(1)> <b>bold</b>')).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(document.querySelector('.chat__body b')).toBeNull();
  });

  it('BPA147_theCounterStartsAtZeroAndFollowsTheText', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    expect(await screen.findByText('0 / 2000')).toBeInTheDocument();

    await user.type(await box(), 'Hello');
    expect(screen.getByText('5 / 2000')).toBeInTheDocument();
  });

  it('BPA147_sendIsDisabledForABlankMessageAndForMoreThan2000Characters', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    const send = await screen.findByRole('button', { name: 'Send' });
    expect(send).toBeDisabled();

    await user.type(await box(), '   ');
    expect(send).toBeDisabled();

    await user.clear(await box());
    await user.click(await box());
    await user.paste('a'.repeat(2000));
    expect(screen.getByText('2000 / 2000')).toBeInTheDocument();
    expect(send).toBeEnabled();

    await user.paste('b');
    expect(screen.getByText('2001 / 2000')).toBeInTheDocument();
    expect(send).toBeDisabled();
  });

  it('BPA147_sendPostsTheTextWithAClientRefClearsTheBoxAndShowsTheMessage', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await user.type(await box(), 'Please check DWG-121');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(sends).toHaveLength(1));
    expect(sends[0].body).toBe('Please check DWG-121');
    expect(sends[0].clientRef).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(await screen.findByText('Please check DWG-121')).toBeInTheDocument();
    expect(await box()).toHaveValue('');
    expect(screen.queryByText('No messages yet')).not.toBeInTheDocument();
  });

  it('BPA147_enterSendsAndShiftEnterAddsALine', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    const field = await box();

    await user.type(field, 'line one{Shift>}{Enter}{/Shift}line two');
    expect(sends).toHaveLength(0);
    expect(field).toHaveValue('line one\nline two');

    await user.type(field, '{Enter}');
    await waitFor(() => expect(sends).toHaveLength(1));
    expect(sends[0].body).toBe('line one\nline two');
  });

  it('BPA147_aFailedSendKeepsTheTextShowsAMessageAndTryAgainSendsTheSameClientRef', async () => {
    sendStatus = [500];
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await user.type(await box(), 'Will it arrive?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t send your message.');
    expect(await box()).toHaveValue('Will it arrive?');

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(sends).toHaveLength(2));
    expect(sends[1].clientRef).toBe(sends[0].clientRef);
    expect(await screen.findByText('Will it arrive?')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('BPA147_theRateLimitShowsTheServersTextAndKeepsTheMessage', async () => {
    sendStatus = [429];
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await user.type(await box(), 'Too fast');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many messages; wait a moment');
    expect(await box()).toHaveValue('Too fast');
  });

  it('BPA147_aMessageFromAnotherUserAppearsWithoutAReloadAndOnlyTheNewOneIsRead', async () => {
    stored = [msg(1, 'time-method-analyst', 'First')];
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await screen.findByText('First');
    await waitFor(() => expect(stream()).toBeDefined());
    act(() => stream().open());

    stored.push(msg(2, 'time-method-analyst', 'Second, live'));
    act(() =>
      stream().emit('chat-message', {
        threadId: THREAD,
        kind: 'WorkPack',
        workpackNumber: 'WP-001201',
        seq: 2,
        sender: 'time-method-analyst',
        sentAt: '2026-12-04T02:15:00Z',
        preview: 'Second, live',
      }),
    );

    expect(await screen.findByText('Second, live')).toBeInTheDocument();
    expect(screen.getAllByText('First')).toHaveLength(1);
    expect(chatGets[chatGets.length - 1]).toContain('afterSeq=1');
  });

  it('BPA147_aMessageOfAnotherWorkPackDoesNotTouchThisThread', async () => {
    stored = [msg(1, 'time-method-analyst', 'First')];
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await screen.findByText('First');
    await waitFor(() => expect(stream()).toBeDefined());
    act(() => stream().open());
    const before = chatGets.length;

    act(() =>
      stream().emit('chat-message', {
        threadId: '22222222-2222-4222-8222-222222222222',
        kind: 'WorkPack',
        workpackNumber: 'WP-009999',
        seq: 9,
        sender: 'supervisor',
        sentAt: '2026-12-04T05:00:00Z',
        preview: 'elsewhere',
      }),
    );
    await new Promise((r) => setTimeout(r, 60));

    expect(chatGets.length).toBe(before);
  });

  it('BPA147_myOwnMessageEchoedByTheStreamIsNotShownTwice', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await waitFor(() => expect(stream()).toBeDefined());
    act(() => stream().open());
    await user.type(await box(), 'Only once');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Only once');

    act(() =>
      stream().emit('chat-message', {
        threadId: THREAD,
        kind: 'WorkPack',
        workpackNumber: 'WP-001201',
        seq: 1,
        sender: 'project-engineer',
        sentAt: '2026-12-04T01:15:00Z',
        preview: 'Only once',
      }),
    );
    await new Promise((r) => setTimeout(r, 60));

    expect(screen.getAllByText('Only once')).toHaveLength(1);
  });

  it('BPA147_openingTheTabMarksTheThreadReadToItsLastMessageAndALiveMessageMarksItAgain', async () => {
    stored = [msg(1, 'time-method-analyst', 'First'), msg(2, 'time-method-analyst', 'Second')];
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await screen.findByText('Second');

    await waitFor(() => expect(reads).toContainEqual({ threadId: THREAD, upToSeq: 2 }));
    await waitFor(() => expect(stream()).toBeDefined());
    act(() => stream().open());

    stored.push(msg(3, 'time-method-analyst', 'Third'));
    act(() =>
      stream().emit('chat-message', {
        threadId: THREAD,
        kind: 'WorkPack',
        workpackNumber: 'WP-001201',
        seq: 3,
        sender: 'time-method-analyst',
        sentAt: '2026-12-04T03:15:00Z',
        preview: 'Third',
      }),
    );
    await screen.findByText('Third');
    await waitFor(() => expect(reads).toContainEqual({ threadId: THREAD, upToSeq: 3 }));
  });

  it('BPA147_aThreadThatHasNoMessageMarksNothingRead', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await screen.findByText('No messages yet');
    await new Promise((r) => setTimeout(r, 60));

    expect(reads).toHaveLength(0);
  });

  it('BPA147_aReconnectReadsTheThreadAgainFromItsLastMessage', async () => {
    stored = [msg(1, 'time-method-analyst', 'First')];
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await screen.findByText('First');
    await waitFor(() => expect(stream()).toBeDefined());
    act(() => stream().open());

    stored.push(msg(2, 'time-method-analyst', 'Sent while the stream was down'));
    act(() => stream().fail());
    await waitFor(() => expect(FakeEventSource.instances.length).toBeGreaterThan(1));
    act(() => stream().open());

    expect(await screen.findByText('Sent while the stream was down')).toBeInTheDocument();
  });

  it('BPA147_aFailedReadShowsTheErrorStateWithTryAgain', async () => {
    chatStatus = 500;
    const { user } = open('project-engineer');
    await user.click(await chatTab());

    expect(await screen.findByText('We couldn’t load your data.')).toBeInTheDocument();
    chatStatus = 200;
    stored = [msg(1, 'supervisor', 'Back again')];
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Back again')).toBeInTheDocument();
  });

  it('BPA147_theChatTabShowsALoadingStateBeforeTheFirstAnswer', async () => {
    let release: () => void = () => {};
    chatGate = new Promise<void>((r) => (release = r));
    const { user } = open('project-engineer');
    await user.click(await chatTab());

    expect(await screen.findByRole('status')).toBeInTheDocument();
    release();
    expect(await screen.findByText('No messages yet')).toBeInTheDocument();
  });

  // --- @ mentions (Build Lead, 4 Dec 2026: a picker and a highlight, text only; nobody is notified: ASSUMPTION) ------------------------------

  it('BPA147_typingAtOpensAListOfPeopleByPersonaName', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await user.type(await box(), 'Hello @');

    const list = await screen.findByRole('listbox', { name: 'People' });
    expect(
      within(list)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Time & Method Analyst', 'Project Engineer', 'Production Planner', 'Production Team', 'Supervisor']);
  });

  it('BPA147_theListNarrowsAsYouTypeAfterTheAt', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await user.type(await box(), '@prod');

    const list = await screen.findByRole('listbox', { name: 'People' });
    expect(
      within(list)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Production Planner', 'Production Team']);
  });

  it('BPA147_enterPicksTheMarkedPersonAndDoesNotSendTheMessage', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    const field = await box();
    await user.type(field, 'Please check @sup');
    await screen.findByRole('listbox', { name: 'People' });
    await user.keyboard('{Enter}');

    expect(field).toHaveValue('Please check @Supervisor ');
    expect(sends).toHaveLength(0);
    expect(screen.queryByRole('listbox', { name: 'People' })).not.toBeInTheDocument();
  });

  it('BPA147_arrowKeysMoveTheMarkAndTabPicks', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    const field = await box();
    await user.type(field, '@prod');
    await screen.findByRole('listbox', { name: 'People' });
    await user.keyboard('{ArrowDown}{Tab}');

    expect(field).toHaveValue('@Production Team ');
  });

  it('BPA147_clickingAPersonPicksThem', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    const field = await box();
    await user.type(field, 'cc @time');
    await user.click(await screen.findByRole('option', { name: 'Time & Method Analyst' }));

    expect(field).toHaveValue('cc @Time & Method Analyst ');
  });

  it('BPA147_escapeClosesTheListAndKeepsTheText', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    const field = await box();
    await user.type(field, '@pro');
    await screen.findByRole('listbox', { name: 'People' });
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('listbox', { name: 'People' })).not.toBeInTheDocument();
    expect(field).toHaveValue('@pro');
  });

  it('BPA147_anAtInsideAWordOrAnEmailOpensNothing', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await user.type(await box(), 'write to a@b');

    expect(screen.queryByRole('listbox', { name: 'People' })).not.toBeInTheDocument();
  });

  it('BPA147_noPersonMatchingShowsNoList', async () => {
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await user.type(await box(), '@zzz');

    expect(screen.queryByRole('listbox', { name: 'People' })).not.toBeInTheDocument();
  });

  it('BPA147_ifThePeopleCannotBeLoadedTypingAndSendingStillWork', async () => {
    peopleStatus = 500;
    const { user } = open('project-engineer');
    await user.click(await chatTab());
    await user.type(await box(), 'hi @sup{Enter}');

    expect(screen.queryByRole('listbox', { name: 'People' })).not.toBeInTheDocument();
    await waitFor(() => expect(sends).toHaveLength(1));
    expect(sends[0].body).toBe('hi @sup');
  });

  it('BPA147_aTaggedPersonShowsHighlightedAndAnUnknownNameDoesNot', async () => {
    stored = [msg(1, 'supervisor', 'Please look, @Project Engineer and @Time & Method Analyst; also @nobody')];
    const { user } = open('project-engineer');
    await user.click(await chatTab());

    const item = (await screen.findAllByRole('listitem')).find((li) => li.className.includes('chat__msg')) as HTMLElement;
    const marks = Array.from(item.querySelectorAll('.chat__mention')).map((m) => m.textContent);
    expect(marks).toEqual(['@Project Engineer', '@Time & Method Analyst']);
    expect(item.querySelector('.chat__body')?.textContent).toBe(
      'Please look, @Project Engineer and @Time & Method Analyst; also @nobody',
    );
  });

  it('BPA147_aTagStillShowsHtmlAsTextOnly', async () => {
    stored = [msg(1, 'supervisor', '@Supervisor <b>bold</b>')];
    const { user } = open('project-engineer');
    await user.click(await chatTab());

    await screen.findByText('@Supervisor');
    expect(document.querySelector('.chat__body b')).toBeNull();
    expect(document.querySelector('.chat__body')?.textContent).toBe('@Supervisor <b>bold</b>');
  });
});
