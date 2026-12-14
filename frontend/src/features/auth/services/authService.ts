import type { Api } from '@/services/apiClient';
import type { Me } from '@/types/api';
import type { LoginResult } from '../auth.types';

/** GET /api/v1/me. Also gives the browser its XSRF-TOKEN cookie before the first POST (S26). */
export async function fetchMe(api: Api): Promise<Me | null> {
  const { data } = await api.GET('/api/v1/me');
  return data ?? null;
}

const hasCsrfCookie = () => document.cookie.split('; ').some((c) => c.startsWith('XSRF-TOKEN='));

/**
 * POST /api/v1/auth/login (S5): the backend checks the password with Camunda once and starts a session.
 * BPA-148 (Ahsan, 14 Dec 2026): logout makes the backend delete the XSRF-TOKEN cookie (AuthController.logout) and the page does not read /me again, so the next login's POST went out with no token and the
 * backend answered 403 (and set a fresh cookie, which is why the second try worked). A login with no token cookie now reads /me first, which sets it (S26).
 */
export async function login(api: Api, username: string, password: string): Promise<LoginResult> {
  if (!hasCsrfCookie()) {
    await api.GET('/api/v1/me');
  }
  const { data, response } = await api.POST('/api/v1/auth/login', { body: { username, password } });
  return data ? { me: data } : { status: response.status };
}

export async function logout(api: Api): Promise<void> {
  await api.POST('/api/v1/auth/logout');
}
