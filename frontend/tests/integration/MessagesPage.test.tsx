import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { App } from '@/App';
import { setStreamBackoff } from '@/features/live';

// BPA-147 checkpoint 5 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-147.md, sections 1.5 and 3): the Messages page, the "Messages" menu item with its unread badge, direct messages and the people
// picker. Built on the Build Lead's decision (4 Dec 2026) without the Product Owner's approval; the prototype has no chat screen, so the layout (a list of conversations and the conversation beside it, one at
// a time on a phone) and the texts ("No conversations yet", "Select a conversation", "New message") are ASSUMPTIONs. The server is a fetch stub and a faked EventSource.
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
}

type Msg = { id: string; threadId: string; seq: number; sender: string; body: string; sentAt: string };
type Thread = {
  id: string;
  kind: 'WorkPack' | 'Direct';
  workpackNumber?: string;
  peer?: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  unreadCount: number;
};
const T_SUP = '11111111-1111-4111-8111-111111111111';
const T_WP = '22222222-2222-4222-8222-222222222222';
const msg = (thread: string, seq: number, sender: string, body: string): Msg => ({
  id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
  threadId: thread,
  seq,
  sender,
  body,
  sentAt: `2026-12-04T${String(seq % 24).padStart(2, '0')}:15:00Z`,
});
const PEOPLE = ['time-method-analyst', 'production-planner', 'production-team', 'supervisor'].map((username) => ({ username }));

let threads: Thread[] = [];
let direct: Record<string, Msg[]> = {};
let wpMessages: Msg[] = [];
let bellMessages = 0;
let threadsStatus = 200;
let sends: Array<{ path: string; body: { body: string; clientRef?: string } }> = [];
let reads: Array<{ threadId: string; upToSeq: number }> = [];
let threadGets = 0;

function seed() {
  threads = [
    {
      id: T_SUP,
      kind: 'Direct',
      peer: 'supervisor',
      lastMessageAt: '2026-12-04T02:15:00Z',
      lastMessagePreview: 'Can you call me?',
      unreadCount: 2,
    },
    {
      id: T_WP,
      kind: 'WorkPack',
      workpackNumber: 'WP-001201',
      lastMessageAt: '2026-12-04T01:15:00Z',
      lastMessagePreview: 'Drawing is ready',
      unreadCount: 0,
    },
  ];
  direct = { supervisor: [msg(T_SUP, 1, 'project-engineer', 'Hello'), msg(T_SUP, 2, 'supervisor', 'Can you call me?')] };
  wpMessages = [msg(T_WP, 3, 'time-method-analyst', 'Drawing is ready')];
  bellMessages = 2;
}

function open(group: string, path = '/messages') {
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
        const send = p.match(/^\/api\/v1\/chat\/direct\/([^/]+)\/messages$/);
        if (send) {
          sends.push({ path: p, body });
          const peer = send[1];
          const thread = threads.find((t) => t.peer === peer);
          const id = thread?.id ?? '33333333-3333-4333-8333-333333333333';
          const mine = msg(id, (direct[peer]?.length ?? 0) + 10, group, body.body);
          direct[peer] = [...(direct[peer] ?? []), mine];
          if (thread) {
            thread.lastMessagePreview = body.body;
          } else {
            threads.unshift({
              id,
              kind: 'Direct',
              peer,
              lastMessageAt: mine.sentAt,
              lastMessagePreview: body.body,
              unreadCount: 0,
            });
          }
          return json(201, mine);
        }
        const read = p.match(/^\/api\/v1\/chat\/threads\/([^/]+)\/read$/);
        if (read) {
          reads.push({ threadId: read[1], upToSeq: body.upToSeq });
          const t = threads.find((x) => x.id === read[1]);
          if (t) {
            bellMessages = Math.max(0, bellMessages - t.unreadCount);
            t.unreadCount = 0;
          }
          return new Response(null, { status: 204 });
        }
        return new Response(null, { status: 204 });
      }
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/me/bell') return json(200, { tasks: 0, messages: bellMessages, total: bellMessages, items: [] });
      if (p === '/api/v1/chat/threads') {
        threadGets += 1;
        return threadsStatus === 200 ? json(200, threads) : json(threadsStatus, { status: threadsStatus, title: 'Error' });
      }
      if (p === '/api/v1/chat/people') return json(200, PEOPLE);
      const dm = p.match(/^\/api\/v1\/chat\/direct\/([^/]+)$/);
      if (dm) {
        const after = Number(url.searchParams.get('afterSeq') ?? '0');
        const all = direct[dm[1]] ?? [];
        const messages = all.filter((m) => m.seq > after);
        return json(200, { ...(all.length > 0 ? { threadId: all[0].threadId } : {}), messages, hasMore: false });
      }
      if (p === '/api/v1/workpacks/WP-001201/chat') {
        const after = Number(url.searchParams.get('afterSeq') ?? '0');
        return json(200, { threadId: T_WP, messages: wpMessages.filter((m) => m.seq > after), hasMore: false });
      }
      if (p === '/api/v1/tasks') return json(200, []);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
  return { user: userEvent.setup() };
}

const stream = () => FakeEventSource.instances[FakeEventSource.instances.length - 1];
const menuLink = () => screen.findByRole('link', { name: /^Messages/ });

describe('BPA-147 the Messages page', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    FakeEventSource.instances = [];
    vi.stubGlobal('EventSource', FakeEventSource);
    seed();
    threadsStatus = 200;
    sends = [];
    reads = [];
    threadGets = 0;
    setStreamBackoff(10, 40);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  // --- the menu ------------------------------------------------------------------------------------------------------------

  it.each(['time-method-analyst', 'project-engineer', 'supervisor', 'project-manager'])(
    'BPA147_theMenuHasMessagesAfterMyTasksFor_%s',
    async (group) => {
      open(group, '/workpacks');
      await menuLink();
      const labels = within(screen.getAllByRole('navigation', { name: 'Main' })[0])
        .getAllByRole('link')
        .map((a) => (a.textContent ?? '').replace(/\d+$/, '').trim());
      // the Project Manager has no Tasks pending item (Ahsan, 18 Dec 2026; changed on purpose)
      expect(labels.slice(0, 3)).toEqual(
        group === 'project-manager' ? ['Dashboard', 'My tasks', 'Work Packs'] : ['Dashboard', 'My tasks', 'Tasks pending'],
      );
      expect(labels[labels.length - 1]).toBe('Messages'); // Messages is the last item (Ahsan, 14 Dec 2026; changed on purpose)
    },
  );

  it('BPA147_aLeadershipOnlyUserHasNoMessagesItemAndTheRouteIsRefused', async () => {
    open('leadership', '/messages');
    expect(await screen.findByText(/You don.t have access to this page/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Messages/ })).not.toBeInTheDocument();
  });

  it('BPA147_theMessagesItemShowsTheUnreadCountAndNothingAtZero', async () => {
    open('project-engineer', '/workpacks');
    const link = await menuLink();
    await waitFor(() => expect(within(link).getByLabelText('2 unread')).toBeInTheDocument());

    cleanup();
    seed();
    bellMessages = 0;
    open('project-engineer', '/workpacks');
    const quiet = await menuLink();
    await waitFor(() => expect(threadGets + 1).toBeGreaterThan(0));
    expect(within(quiet).queryByLabelText(/unread/)).not.toBeInTheDocument();
  });

  // --- the list ------------------------------------------------------------------------------------------------------------

  it('BPA147_theListShowsEachConversationWithItsLastMessageAndUnreadCount', async () => {
    open('project-engineer');
    expect(await screen.findByRole('heading', { level: 1, name: 'Messages' })).toBeInTheDocument();

    const list = await screen.findByRole('list', { name: 'Conversations' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('Supervisor')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Can you call me?')).toBeInTheDocument();
    expect(within(rows[0]).getByLabelText('2 unread')).toBeInTheDocument();
    expect(rows[0]).toHaveClass('messages__row--unread');
    expect(within(rows[1]).getByText('Work Pack WP-001201')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Drawing is ready')).toBeInTheDocument();
    expect(within(rows[1]).queryByLabelText(/unread/)).not.toBeInTheDocument();
    expect(rows[1]).not.toHaveClass('messages__row--unread');
  });

  it('BPA147_noConversationSaysSoAndThePanePromptsToSelectOne', async () => {
    threads = [];
    open('project-engineer');

    expect(await screen.findByText('No conversations yet')).toBeInTheDocument();
    expect(screen.getByText('Select a conversation')).toBeInTheDocument();
  });

  it('BPA147_aFailedListShowsTheErrorStateWithTryAgain', async () => {
    threadsStatus = 500;
    const { user } = open('project-engineer');

    expect(await screen.findByText('We couldn’t load your data.')).toBeInTheDocument();
    threadsStatus = 200;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('list', { name: 'Conversations' })).toBeInTheDocument();
  });

  // --- a conversation ------------------------------------------------------------------------------------------------------

  it('BPA147_openingADirectConversationShowsItsMessagesMarksItReadAndClearsTheUnread', async () => {
    const { user } = open('project-engineer');
    await user.click(await screen.findByRole('link', { name: /Supervisor/ }));

    expect(window.location.pathname).toBe('/messages/direct/supervisor');
    const pane = await screen.findByRole('region', { name: 'Conversation' });
    expect(await within(pane).findByText('Can you call me?')).toBeInTheDocument();
    expect(within(pane).getByText('Hello')).toBeInTheDocument();
    expect(within(pane).getByRole('heading', { level: 2, name: 'Supervisor' })).toBeInTheDocument();
    await waitFor(() => expect(reads).toContainEqual({ threadId: T_SUP, upToSeq: 2 }));
    await waitFor(() => expect(screen.queryByLabelText('2 unread')).not.toBeInTheDocument());
  });

  it('BPA147_aWorkPackConversationShowsItsMessagesWithALinkToTheWorkPack', async () => {
    open('project-engineer', '/messages/workpacks/WP-001201');

    const pane = await screen.findByRole('region', { name: 'Conversation' });
    expect(await within(pane).findByText('Drawing is ready')).toBeInTheDocument();
    expect(within(pane).getByRole('heading', { level: 2, name: 'Work Pack WP-001201' })).toBeInTheDocument();
    expect(within(pane).getByRole('link', { name: 'Open Work Pack' })).toHaveAttribute('href', '/workpacks/WP-001201');
  });

  it('BPA147_aDirectMessageIsSentToThatPersonAndShowsAtOnceAndTheListFollows', async () => {
    const { user } = open('project-engineer', '/messages/direct/supervisor');
    const field = await screen.findByRole('textbox', { name: 'Message' });
    await user.type(field, 'On my way');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(sends).toHaveLength(1));
    expect(sends[0].path).toBe('/api/v1/chat/direct/supervisor/messages');
    expect(sends[0].body.body).toBe('On my way');
    expect(sends[0].body.clientRef).toMatch(/^[0-9a-f-]{36}$/);
    const pane = screen.getByRole('region', { name: 'Conversation' });
    expect(await within(pane).findByText('On my way')).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Conversations' });
    expect(await within(list).findByText('On my way')).toBeInTheDocument();
  });

  it('BPA147_theDirectComposerOffersTheAtPicker', async () => {
    const { user } = open('project-engineer', '/messages/direct/supervisor');
    await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'ask @prod');

    const options = await screen.findAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Production Planner', 'Production Team']);
  });

  // --- a new conversation --------------------------------------------------------------------------------------------------

  it('BPA147_newMessageListsThePeopleByNameAndPickingOneOpensTheirConversation', async () => {
    const { user } = open('project-engineer');
    await user.click(await screen.findByRole('button', { name: 'New message' }));

    const people = await screen.findByRole('list', { name: 'Start a conversation with' });
    expect(
      within(people)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Time & Method Analyst', 'Production Planner', 'Production Team', 'Supervisor']);
    await user.click(within(people).getByRole('button', { name: 'Production Planner' }));

    expect(window.location.pathname).toBe('/messages/direct/production-planner');
    const pane = await screen.findByRole('region', { name: 'Conversation' });
    expect(await within(pane).findByText('No messages yet')).toBeInTheDocument();
    expect(within(pane).getByRole('heading', { level: 2, name: 'Production Planner' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Start a conversation with' })).not.toBeInTheDocument();
  });

  it('BPA147_theFirstMessageToAPersonCreatesTheConversationInTheList', async () => {
    const { user } = open('project-engineer', '/messages/direct/production-planner');
    await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Hi planner');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    const list = await screen.findByRole('list', { name: 'Conversations' });
    expect(await within(list).findByText('Production Planner')).toBeInTheDocument();
    expect(within(list).getByText('Hi planner')).toBeInTheDocument();
  });

  // --- live ----------------------------------------------------------------------------------------------------------------

  it('BPA147_aNewMessageUpdatesTheListWithoutAReload', async () => {
    open('project-engineer');
    await screen.findByRole('list', { name: 'Conversations' });
    await waitFor(() => expect(stream()).toBeDefined());
    act(() => stream().open());
    const before = threadGets;

    threads[1].lastMessagePreview = 'New drawing rev B';
    threads[1].unreadCount = 1;
    bellMessages = 3;
    act(() =>
      stream().emit('chat-message', {
        threadId: T_WP,
        kind: 'WorkPack',
        workpackNumber: 'WP-001201',
        seq: 4,
        sender: 'time-method-analyst',
        sentAt: '2026-12-04T04:15:00Z',
        preview: 'New drawing rev B',
      }),
    );

    expect(await screen.findByText('New drawing rev B')).toBeInTheDocument();
    expect(threadGets).toBeGreaterThan(before);
  });

  it('BPA147_aMessageInTheOpenDirectConversationAppearsAndIsReadAtOnce', async () => {
    open('project-engineer', '/messages/direct/supervisor');
    const pane = await screen.findByRole('region', { name: 'Conversation' });
    await within(pane).findByText('Can you call me?');
    await waitFor(() => expect(stream()).toBeDefined());
    act(() => stream().open());

    direct.supervisor.push(msg(T_SUP, 5, 'supervisor', 'Are you there?'));
    act(() =>
      stream().emit('chat-message', {
        threadId: T_SUP,
        kind: 'Direct',
        peer: 'supervisor',
        seq: 5,
        sender: 'supervisor',
        sentAt: '2026-12-04T05:15:00Z',
        preview: 'Are you there?',
      }),
    );

    expect(await within(pane).findByText('Are you there?')).toBeInTheDocument();
    await waitFor(() => expect(reads).toContainEqual({ threadId: T_SUP, upToSeq: 5 }));
  });

  // --- the phone -----------------------------------------------------------------------------------------------------------

  it.each(['.messages', '.messages__list', '.messages__pane'])('BPA147_phone_%s', (selector) => {
    const css = readFileSync('src/styles/global.css', 'utf8').replace(/\r\n/g, '\n');
    const phone = css
      .split('@media (max-width: 640px) {')
      .slice(1)
      .map((chunk) => chunk.slice(0, chunk.indexOf('\n}\n') + 3))
      .join('\n');
    expect(phone).toContain(selector);
  });
});
