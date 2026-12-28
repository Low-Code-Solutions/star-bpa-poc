import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { App } from '@/App';
import { setStreamBackoff } from '@/features/live';

// BPA-147 checkpoint 3 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-147.md, sections 3.5 and 6): the notification bell in the top bar and the live stream behind it. Built on the Build Lead's decision
// (4 Dec 2026) without the Product Owner's approval; the empty text, the count pill and the "Reconnecting…" line are ASSUMPTIONs (the prototype has a bell and a dot but no panel text). The server is a fetch
// stub and a faked EventSource, so the tests drive the stream by hand. The bell is the prototype's 40 px "Notifications" icon button (docs/ui-screen-map.md 11.2), before "Dark mode".
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A fake EventSource: the test opens, emits and fails it. */
class FakeEventSource {
  static instances: FakeEventSource[] = [];
  url: string;
  readyState = 0;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  listeners: Record<string, Array<(e: { data: string; lastEventId: string }) => void>> = {};
  closed = false;
  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }
  addEventListener(name: string, fn: (e: { data: string; lastEventId: string }) => void) {
    (this.listeners[name] ??= []).push(fn);
  }
  removeEventListener() {}
  close() {
    this.closed = true;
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

type Item = {
  kind: 'Task' | 'Message';
  title: string;
  at: string;
  text?: string;
  key?: string;
  threadId?: string;
  workpackNumber?: string;
  peer?: string;
};
const bellOf = (tasks: number, messages: number, items: Item[] = []) => ({ tasks, messages, total: tasks + messages, items });

let bell: unknown;
let bellStatus = 200;
let bellDelay: Promise<void> | null = null;
let me401 = false;
let posts: Array<{ path: string; body: unknown }> = [];
let bellGets = 0;
let threads: unknown[] = [];

function open(group: string, path = '/workpacks') {
  // the Work Packs page: a quiet page the stub can answer (the Dashboard sections need real figures, which this file does not fake)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (input.method === 'POST') {
        posts.push({
          path: p,
          body: await input
            .clone()
            .json()
            .catch(() => null),
        });
        if (p === '/api/v1/me/bell/tasks-seen') {
          const b = bell as { messages: number; items: Array<{ kind: string }> };
          bell = bellOf(0, b.messages, b.items.filter((i) => i.kind === 'Message') as Item[]);
        }
        return new Response(null, { status: 204 });
      }
      if (p === '/api/v1/me') return me401 ? json(401, { status: 401 }) : json(200, { username: group, groups: [group] });
      if (p === '/api/v1/me/bell') {
        bellGets += 1;
        if (bellDelay) await bellDelay;
        return bellStatus === 200 ? json(200, bell) : json(bellStatus, { status: bellStatus, title: 'Error', detail: 'boom' });
      }
      if (p === '/api/v1/chat/threads') return json(200, threads);
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }]);
      if (p === '/api/v1/tasks') return json(200, []);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', path);
  render(<App />);
  return { user: userEvent.setup() };
}

const button = () => screen.findByRole('button', { name: 'Notifications' });
const stream = () => FakeEventSource.instances[FakeEventSource.instances.length - 1];

describe('BPA-147 the notification bell', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    FakeEventSource.instances = [];
    vi.stubGlobal('EventSource', FakeEventSource);
    bell = bellOf(0, 0);
    bellStatus = 200;
    bellDelay = null;
    me401 = false;
    posts = [];
    bellGets = 0;
    threads = [];
    setStreamBackoff(10, 40);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  // --- the button ---------------------------------------------------------------------------------------------------------

  it('BPA147_theBellIsInTheTopBarBeforeDarkModeAndLogout', async () => {
    open('project-engineer');
    const bellButton = await button();
    expect(bellButton).toHaveAttribute('title', 'Notifications');
    expect(bellButton).toHaveClass('topbar__icon');
    expect(bellButton.querySelector('svg')).not.toBeNull();
    const names = within(screen.getByRole('banner'))
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label'));
    expect(names.indexOf('Notifications')).toBeLessThan(names.indexOf('Dark mode'));
    expect(names.indexOf('Dark mode')).toBeLessThan(names.indexOf('Logout'));
  });

  // changed 8 Dec 2026 (Ahsan): a leadership-only user now has a bell in the top bar too, on every page; it opens the derived Notifications (nothing stored, as before) and there is still no stream or chat (ADR 0005)
  it('BPA118_aLeadershipOnlyUserHasTheBellButNoStream', async () => {
    open('leadership');
    await screen.findByRole('heading', { level: 1, name: 'Work Packs' });
    const topbar = document.querySelector('header.topbar') as HTMLElement;
    expect(within(topbar).getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('BPA147_noCountWhenThereIsNothingNew', async () => {
    open('project-engineer');
    await button();
    await waitFor(() => expect(bellGets).toBeGreaterThan(0));
    expect(document.querySelector('.bell__count')).toBeNull();
  });

  it.each([
    [1, '1'],
    [9, '9'],
    [10, '9+'],
    [57, '9+'],
  ])('BPA147_theCountPillShows_%i_as_%s', async (total, shown) => {
    bell = bellOf(total, 0);
    open('project-engineer');
    await button();
    await waitFor(() => expect(document.querySelector('.bell__count')).toHaveTextContent(shown));
    expect(document.querySelector('.bell__count')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(`${total} new`);
  });

  // --- the panel ----------------------------------------------------------------------------------------------------------

  it('BPA147_theButtonOpensTheNotificationsPanelAndEscapeClosesItAndReturnsFocus', async () => {
    const { user } = open('project-engineer');
    const bellButton = await button();

    await user.click(bellButton);
    const dialog = await screen.findByRole('dialog', { name: 'Notifications' });
    expect(within(dialog).getByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Mark all as read' })).toBeInTheDocument();
    expect(bellButton).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();
    expect(bellButton).toHaveFocus();
    expect(bellButton).toHaveAttribute('aria-expanded', 'false');
  });

  it('BPA147_aClickOutsideClosesThePanel', async () => {
    const { user } = open('project-engineer');
    await user.click(await button());
    await screen.findByRole('dialog', { name: 'Notifications' });

    await user.click(screen.getByRole('main'));

    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();
  });

  it('BPA147_theListShowsTasksAndMessagesWithTheirTextsNewestFirst', async () => {
    bell = bellOf(1, 2, [
      { kind: 'Task', title: 'Schedule Work Pack', at: '2026-12-04T09:00:00Z', key: '77', workpackNumber: 'WP-000457' },
      {
        kind: 'Message',
        title: 'time-method-analyst',
        text: 'Drawing DWG-118 is ready',
        at: '2026-12-04T08:30:00Z',
        threadId: 't1',
        workpackNumber: 'WP-000457',
      },
      {
        kind: 'Message',
        title: 'supervisor',
        text: 'Can you call me?',
        at: '2026-12-04T08:00:00Z',
        threadId: 't2',
        peer: 'supervisor',
      },
    ]);
    const { user } = open('project-engineer');
    await user.click(await button());
    const dialog = await screen.findByRole('dialog', { name: 'Notifications' });

    const rows = await within(dialog).findAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('New task: Schedule Work Pack · WP-000457'),
      expect.stringContaining('Time & Method Analyst: Drawing DWG-118 is ready'),
      expect.stringContaining('Supervisor: Can you call me?'),
    ]);
    expect(rows[0]).toHaveTextContent('04-Dec-2026');
  });

  it('BPA147_aTaskItemOpensMyTasksAndAWorkPackMessageOpensItsWorkPackAndClosesThePanel', async () => {
    bell = bellOf(1, 1, [
      { kind: 'Task', title: 'Schedule Work Pack', at: '2026-12-04T09:00:00Z', key: '77', workpackNumber: 'WP-000457' },
      {
        kind: 'Message',
        title: 'time-method-analyst',
        text: 'Hello',
        at: '2026-12-04T08:30:00Z',
        threadId: 't1',
        workpackNumber: 'WP-000457',
      },
    ]);
    const { user } = open('project-engineer');
    await user.click(await button());
    await user.click(await screen.findByRole('button', { name: /New task: Schedule Work Pack/ }));
    expect(window.location.pathname).toBe('/tasks');
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();

    await user.click(await button());
    await user.click(await screen.findByRole('button', { name: /Time & Method Analyst: Hello/ }));
    expect(window.location.pathname).toBe('/workpacks/WP-000457');
  });

  // CP5 (changed on purpose): until the Messages page existed a direct-message item was plain text; now it opens that conversation
  it('BPA147_aDirectMessageItemOpensThatConversationOnTheMessagesPage', async () => {
    bell = bellOf(0, 1, [
      {
        kind: 'Message',
        title: 'supervisor',
        text: 'Can you call me?',
        at: '2026-12-04T08:00:00Z',
        threadId: 't2',
        peer: 'supervisor',
      },
    ]);
    const { user } = open('project-engineer');
    await user.click(await button());
    await user.click(await screen.findByRole('button', { name: /Supervisor: Can you call me/ }));

    expect(window.location.pathname).toBe('/messages/direct/supervisor');
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();
  });

  it('BPA147_anEmptyBellSaysYouAreAllCaughtUp', async () => {
    const { user } = open('project-engineer');
    await user.click(await button());

    expect(await screen.findByText('You are all caught up')).toBeInTheDocument();
  });

  it('BPA147_whileTheBellLoadsThePanelShowsTheLoadingStateAndNoOldFigures', async () => {
    let release = () => {};
    bellDelay = new Promise<void>((resolve) => (release = resolve));
    const { user } = open('project-engineer');
    await user.click(await button());

    expect(await screen.findByLabelText('Loading data')).toBeInTheDocument();
    expect(screen.queryByText('You are all caught up')).not.toBeInTheDocument();
    release();
    expect(await screen.findByText('You are all caught up')).toBeInTheDocument();
  });

  it('BPA147_aFailedReadShowsTheErrorStateAndTryAgainReadsAgain', async () => {
    bellStatus = 500;
    const { user } = open('project-engineer');
    await user.click(await button());
    const dialog = await screen.findByRole('dialog', { name: 'Notifications' });
    expect(await within(dialog).findByText('We couldn’t load your data.')).toBeInTheDocument();
    expect(within(dialog).queryByText('You are all caught up')).not.toBeInTheDocument();

    bellStatus = 200;
    bell = bellOf(0, 0);
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }));

    expect(await within(dialog).findByText('You are all caught up')).toBeInTheDocument();
  });

  it('BPA147_markAllAsReadMarksTheTasksSeenAndEveryUnreadThreadReadAndEmptiesTheBell', async () => {
    bell = bellOf(1, 3, [{ kind: 'Task', title: 'Schedule Work Pack', at: '2026-12-04T09:00:00Z', key: '77' }]);
    threads = [
      {
        id: 'aaaa0000-0000-4000-8000-000000000001',
        kind: 'Direct',
        peer: 'supervisor',
        lastMessageAt: '2026-12-04T08:00:00Z',
        lastMessagePreview: 'x',
        unreadCount: 2,
      },
      {
        id: 'bbbb0000-0000-4000-8000-000000000002',
        kind: 'WorkPack',
        workpackNumber: 'WP-000457',
        lastMessageAt: '2026-12-04T08:00:00Z',
        lastMessagePreview: 'y',
        unreadCount: 1,
      },
      {
        id: 'cccc0000-0000-4000-8000-000000000003',
        kind: 'Direct',
        peer: 'timekeeper',
        lastMessageAt: '2026-12-04T07:00:00Z',
        lastMessagePreview: 'z',
        unreadCount: 0,
      },
    ];
    const { user } = open('project-engineer');
    await user.click(await button());
    const dialog = await screen.findByRole('dialog', { name: 'Notifications' });
    await within(dialog).findAllByRole('listitem');

    bell = bellOf(0, 0); // what the server answers after the reads
    await user.click(within(dialog).getByRole('button', { name: 'Mark all as read' }));

    await waitFor(() => expect(posts.map((p) => p.path)).toContain('/api/v1/me/bell/tasks-seen'));
    const reads = posts.filter((p) => p.path.startsWith('/api/v1/chat/threads/'));
    expect(reads.map((p) => p.path).sort()).toEqual([
      '/api/v1/chat/threads/aaaa0000-0000-4000-8000-000000000001/read',
      '/api/v1/chat/threads/bbbb0000-0000-4000-8000-000000000002/read',
    ]); // only the threads with something unread
    expect((reads[0].body as { upToSeq: number }).upToSeq).toBeGreaterThan(1_000_000);
    expect(await within(dialog).findByText('You are all caught up')).toBeInTheDocument();
    expect(document.querySelector('.bell__count')).toBeNull();
  });

  // --- the live stream ----------------------------------------------------------------------------------------------------

  it('BPA147_theStreamIsOpenedOnTheSameOriginAndATaskEventRefreshesTheBell', async () => {
    open('project-engineer');
    await button();
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    expect(stream().url).toBe('/api/v1/me/stream');
    await waitFor(() => expect(bellGets).toBeGreaterThan(0));

    bell = bellOf(1, 0, [{ kind: 'Task', title: 'Sign off release', at: '2026-12-04T09:00:00Z', key: '9' }]);
    act(() =>
      stream().emit(
        'task-created',
        { key: '9', name: 'Sign off release', elementId: 'UserTask_SignOffRelease', creationDate: '2026-12-04T09:00:00Z' },
        '9',
      ),
    );

    await waitFor(() => expect(document.querySelector('.bell__count')).toHaveTextContent('1'));
  });

  it('BPA147_aChatEventRefreshesTheBellToo', async () => {
    open('project-engineer');
    await button();
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));

    bell = bellOf(0, 2);
    act(() =>
      stream().emit(
        'chat-message',
        {
          threadId: 't',
          kind: 'Direct',
          peer: 'supervisor',
          seq: 5,
          sender: 'supervisor',
          sentAt: '2026-12-04T09:00:00Z',
          preview: 'hi',
        },
        '5',
      ),
    );

    await waitFor(() => expect(document.querySelector('.bell__count')).toHaveTextContent('2'));
  });

  it('BPA147_whenTheStreamDropsThePanelSaysReconnectingAndANewStreamIsOpenedWithABackoff', async () => {
    const { user } = open('project-engineer');
    await button();
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    act(() => stream().open());
    await user.click(await button());
    const dialog = await screen.findByRole('dialog', { name: 'Notifications' });
    expect(within(dialog).queryByText('Reconnecting…')).not.toBeInTheDocument();

    act(() => FakeEventSource.instances[0].fail());

    expect(await within(dialog).findByText('Reconnecting…')).toBeInTheDocument();
    expect(FakeEventSource.instances[0].closed).toBe(true);
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(2)); // after the first back-off (10 ms in the test)
    const before = bellGets;
    act(() => stream().fail()); // the second attempt fails as well: a longer wait, still one new stream at a time
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(3));
    act(() => stream().open());

    await waitFor(() => expect(within(dialog).queryByText('Reconnecting…')).not.toBeInTheDocument());
    await waitFor(() => expect(bellGets).toBeGreaterThan(before)); // after a reconnect the bell is read again: events are not replayed
  });

  it('BPA147_aClosedStreamWithAnExpiredSessionLeadsToTheLogin', async () => {
    open('project-engineer');
    await button();
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    me401 = true;

    act(() => FakeEventSource.instances[0].fail());

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(FakeEventSource.instances).toHaveLength(1); // no new stream for a dead session
  });

  it('BPA147_logoutClosesTheStream', async () => {
    const { user } = open('project-engineer');
    await button();
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));

    await user.click(screen.getByRole('button', { name: 'Logout' }));

    await waitFor(() => expect(FakeEventSource.instances[0].closed).toBe(true));
  });

  // --- seen ---------------------------------------------------------------------------------------------------------------

  it('BPA147_openingMyTasksMarksTheTasksSeenOnce', async () => {
    open('project-engineer', '/tasks');
    await screen.findByRole('heading', { level: 1, name: 'My tasks' });

    await waitFor(() => expect(posts.filter((p) => p.path === '/api/v1/me/bell/tasks-seen')).toHaveLength(1));
  });

  it('BPA147_aPageThatIsNotMyTasksDoesNotMarkTasksSeen', async () => {
    open('project-engineer', '/workpacks');
    await screen.findByRole('heading', { level: 1, name: 'Work Packs' });
    await button();

    expect(posts.filter((p) => p.path === '/api/v1/me/bell/tasks-seen')).toHaveLength(0);
  });
});

describe('BPA-147 the bell stylesheet rules', () => {
  const css = readFileSync('src/styles/global.css', 'utf8').replace(/\r\n/g, '\n');
  const rule = (selector: string) => {
    const start = css.indexOf(`\n${selector} {`);
    return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
  };

  it('BPA147_theCountPillUsesTheProtoypesDotColour', () => {
    expect(rule('.bell__count')).toContain('background: var(--accent)');
    expect(rule('.bell__count')).toContain('border-radius: 999px');
  });

  it('BPA147_thePanelIsAPopoverOfThePrototypesTokens', () => {
    const panel = rule('.bell__panel');
    expect(panel).toContain('border-radius: 12px');
    expect(panel).toContain('border: 1px solid #e4e7ec');
    expect(panel).toContain('box-shadow: 0 6px 20px rgba(31, 42, 48, 0.1)');
    expect(panel).toContain('z-index: 20');
  });

  it('BPA147_atPhoneWidthThePanelIsAFullWidthSheet', () => {
    const phone = css
      .split('@media (max-width: 640px) {')
      .slice(1)
      .map((chunk) => chunk.slice(0, chunk.indexOf('\n}\n') + 3))
      .join('\n');
    expect(phone).toContain('.bell__panel');
    expect(phone).toMatch(/\.bell__panel \{[^}]*position: fixed/);
  });
});
