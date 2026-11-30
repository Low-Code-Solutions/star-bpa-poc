import createClient from 'openapi-fetch';
import type { DashboardPaths } from '@/features/dashboard/dashboard.types';

/**
 * The client of the figures that have no backend endpoint yet (BPA-127): WireMock, through the same-origin path /mock (Vite proxy and nginx; decision of Ahsan, 30 Nov 2026, an exception to
 * "React calls only the backend", ADR 0004; demo builds only). Typed by the hand-written DashboardPaths of the plan's draft contract. The persona goes in X-Persona so a stub can answer per role.
 * Off by default: it is on only when VITE_DASHBOARD_MOCK=true (.env.development, the compose demo build, the tests); otherwise the reads fail and the widgets show the error state.
 */
export const MOCK_ENABLED = import.meta.env.VITE_DASHBOARD_MOCK === 'true';

export function mockApiClient() {
  // fetch is looked up per call so tests can stub it.
  return createClient<DashboardPaths>({
    baseUrl: `${window.location.origin}/mock`,
    credentials: 'omit',
    fetch: (request) => globalThis.fetch(request),
  });
}

export type MockApi = ReturnType<typeof mockApiClient>;
