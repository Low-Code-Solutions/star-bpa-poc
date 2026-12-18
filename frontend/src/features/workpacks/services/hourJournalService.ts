import type { Api } from '@/services/apiClient';
import type { HourJournalRow } from '@/types/api';

/** GET /api/v1/hour-journals (BPA-148): the Hour Journal list, a row per Work Pack with a Header, in the user's projects (ppc-team only). Throws when the call failed. */
export async function listHourJournals(api: Api): Promise<HourJournalRow[]> {
  const { data, response } = await api.GET('/api/v1/hour-journals');
  if (!response.ok) {
    throw new Error(`The Hour Journal could not be read (${response.status})`);
  }
  return Array.isArray(data) ? data : [];
}
