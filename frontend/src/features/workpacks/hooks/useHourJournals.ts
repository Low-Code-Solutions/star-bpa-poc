import { useQuery } from '@tanstack/react-query';
import type { Api } from '@/services/apiClient';
import { listHourJournals } from '../services/hourJournalService';

/** The Hour Journal list (BPA-148). */
export function useHourJournals(api: Api) {
  return useQuery({ queryKey: ['hour-journals'], queryFn: () => listHourJournals(api) });
}
