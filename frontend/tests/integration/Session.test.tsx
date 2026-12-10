import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';

// BPA-47 review: the portal keeps no server data across sessions, and keeps its URL (no redirect). The backend is a fetch
// stub with two personas: the analyst has one open task, the production team member none.
const TASKS: Record<string, unknown[]> = {
  'time-method-analyst': [
    {
      key: '2251799813690093',
      name: 'Create Work Pack',
      elementId: 'UserTask_CreateWorkPack',
      processInstanceKey: '2251799813690086',
      creationDate: '2026-10-21T06:00:00Z',
    },
  ],
  'production-team': [],
};

/** gate: the production team member's task list is held until the test releases it, so a stale list would stay visible. */
function fakeBackend(gate: Promise<void> = Promise.resolve()) {
  let session: { username: string; groups: string[] } | null = null;
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  return vi.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    if (path === '/api/v1/me') {
      return session ? json(200, session) : json(401, { status: 401 });
    }
    if (path === '/api/v1/auth/login') {
      const { username } = JSON.parse(await input.clone().text()) as { username: string };
      session = { username, groups: [username] };
      return json(200, session);
    }
    if (path === '/api/v1/auth/logout') {
      session = null;
      return new Response(null, { status: 204 });
    }
    if (path === '/api/v1/tasks') {
      if (session?.username === 'production-team') {
        await gate;
      }
      return session ? json(200, TASKS[session.username] ?? []) : json(401, { status: 401 });
    }
    return json(404, {});
  });
}

/** BPA-146: the task list is on My tasks, not on the Dashboard. */
async function goToMyTasks(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(screen.getAllByRole('navigation', { name: 'Main' })[0]).getByRole('link', { name: /^My tasks/ }));
}

async function logIn(user: ReturnType<typeof userEvent.setup>, username: string, landing = 'Dashboard') {
  await user.type(await screen.findByLabelText('Username'), username);
  await user.type(screen.getByLabelText('Password'), 'right');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByRole('heading', { level: 1, name: landing });
}

describe('Session', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-123';
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it("does not show the previous user's tasks after logout and a new login", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal('fetch', fakeBackend(gate));
    const user = userEvent.setup();
    render(<App />);

    await logIn(user, 'time-method-analyst');
    await goToMyTasks(user);
    expect(await screen.findByRole('button', { name: 'Create Work Pack' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Logout' }));
    await logIn(user, 'production-team', 'My tasks'); // the URL (/tasks) is kept after the logout, so the new user lands on My tasks

    // While the new user's list is still on its way: never the analyst's task.
    expect(screen.queryByRole('button', { name: 'Create Work Pack' })).not.toBeInTheDocument();
    release();
    expect(
      await within(screen.getByRole('region', { name: 'My tasks' })).findByText(
        'No open tasks. Tasks appear here when a Work Pack needs your action.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create Work Pack' })).not.toBeInTheDocument();
  });

  it('shows the login at any URL, keeps the URL while logged out and lands on the Dashboard after login', async () => {
    window.history.replaceState(null, '', '/some/old/link');
    vi.stubGlobal('fetch', fakeBackend());
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByLabelText('Username')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/some/old/link');
    await logIn(user, 'time-method-analyst');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument(); // BPA-146: the Dashboard has no task list
    expect(window.location.pathname).toBe('/'); // BPA-148 (changed on purpose): a login lands on the Dashboard, not on the page the last user left
  });
});
