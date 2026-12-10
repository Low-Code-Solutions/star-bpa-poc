import { afterEach, describe, expect, it, vi } from 'vitest';
import { Link, Route, Routes } from 'react-router';
import { cleanup, fireEvent, render, screen } from '@tests/test-utils';
import { AuthProvider } from '@/context/AuthContext';
import { MainLayout } from '@/layouts/MainLayout';
import { apiClient } from '@/services/apiClient';
import { ProtectedRoute } from './ProtectedRoute';

// BPA-148: a login lands on the Dashboard, not on the page the last user left; every navigation shows the new page from its top.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': status === 200 ? 'application/json' : 'application/problem+json' },
  });

describe('landing after login and scroll', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA148_aLoginAfterTheLoginPageLandsOnTheDashboard', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: Request | string) => {
        const url = typeof input === 'string' ? input : input.url;
        return url.includes('/auth/login')
          ? json({ username: 'supervisor', groups: ['supervisor'] })
          : json({ status: 401 }, 401);
      }),
    );
    render(
      <AuthProvider api={apiClient()}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route index element={<p>Dashboard page</p>} />
            <Route path="my-tasks" element={<p>My tasks page</p>} />
          </Route>
        </Routes>
      </AuthProvider>,
      { route: { pathname: '/my-tasks' } },
    );
    fireEvent.change(await screen.findByLabelText('Username'), { target: { value: 'supervisor' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(screen.queryByText('My tasks page')).not.toBeInTheDocument();
  });

  it('BPA148_aSessionThatIsAlreadyOpenKeepsTheAddressedPage', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ username: 'supervisor', groups: ['supervisor'] })),
    );
    render(
      <AuthProvider api={apiClient()}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route index element={<p>Dashboard page</p>} />
            <Route path="my-tasks" element={<p>My tasks page</p>} />
          </Route>
        </Routes>
      </AuthProvider>,
      { route: { pathname: '/my-tasks' } },
    );
    expect(await screen.findByText('My tasks page')).toBeInTheDocument();
  });

  it('BPA148_everyNavigationScrollsToTheTop', async () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: Request | string) =>
        (typeof input === 'string' ? input : input.url).endsWith('/api/v1/me')
          ? json({ username: 'supervisor', groups: ['supervisor'] })
          : json([]),
      ),
    );
    render(
      <AuthProvider api={apiClient()}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout api={apiClient()} />}>
              <Route index element={<Link to="/manpower">Go to manpower</Link>} />
              <Route path="manpower" element={<p>Manpower page</p>} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>,
    );
    fireEvent.click(await screen.findByText('Go to manpower'));
    expect(await screen.findByText('Manpower page')).toBeInTheDocument();
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
  });
});
