import { describe, expect, it } from 'vitest';
import type { Api } from '@/services/apiClient';
import { listWorkPacks } from './workpackService';

/** A GET that answers with this status, as openapi-fetch does (it does not throw on a 4xx or 5xx). */
function answering(status: number, data?: unknown): Api {
  return { GET: async () => ({ data, error: status >= 400 ? {} : undefined, response: { status } }) } as unknown as Api;
}

describe('listWorkPacks', () => {
  it('BPA_aRefusedListIsNoRowsNotAServiceFailure', async () => {
    // The service answered 403 (no project of this user): "the data service did not answer" would be untrue.
    expect(await listWorkPacks(answering(403), {})).toEqual([]);
    expect(await listWorkPacks(answering(400), { weekEnding: '2026-12-08' })).toEqual([]);
  });

  it('BPA_aServiceFailureStaysAFailure', async () => {
    expect(await listWorkPacks(answering(500), {})).toBeNull();
    const down = { GET: async () => Promise.reject(new Error('network')) } as unknown as Api;
    expect(await listWorkPacks(down, {})).toBeNull();
  });
});
