import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/apiClient';
import { login } from './authService';

// BPA-148: logout deletes the XSRF-TOKEN cookie; a login straight after it must read /me first, or the POST has no token and the backend answers 403.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ME = { username: 'time-method-analyst', groups: ['time-method-analyst'] };

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
});

describe('BPA148 login after logout', () => {
  it('BPA148_aLoginWithNoTokenCookieReadsMeFirstAndSendsTheToken', async () => {
    const calls: string[] = [];
    const tokens: (string | null)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: Request) => {
        const p = new URL(input.url).pathname;
        calls.push(`${input.method} ${p}`);
        if (p === '/api/v1/me') {
          document.cookie = 'XSRF-TOKEN=fresh-token'; // what the backend's Set-Cookie does
          return json(401, {});
        }
        tokens.push(input.headers.get('X-XSRF-TOKEN'));
        return json(200, ME);
      }),
    );
    const result = await login(apiClient(), 'time-method-analyst', 'pw');
    expect(calls).toEqual(['GET /api/v1/me', 'POST /api/v1/auth/login']);
    expect(tokens).toEqual(['fresh-token']);
    expect('me' in result).toBe(true);
  });

  it('BPA148_aLoginWithATokenCookieDoesNotReadMeAgain', async () => {
    document.cookie = 'XSRF-TOKEN=have-it';
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: Request) => {
        calls.push(`${input.method} ${new URL(input.url).pathname}`);
        return json(200, ME);
      }),
    );
    await login(apiClient(), 'time-method-analyst', 'pw');
    expect(calls).toEqual(['POST /api/v1/auth/login']);
  });
});
