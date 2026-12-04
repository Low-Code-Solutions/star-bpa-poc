import { useQuery } from '@tanstack/react-query';
import type { Api } from '@/services/apiClient';
import { getBell } from '../services/bellService';

/** The bell (['bell']); the live stream refetches it on every event and after a reconnect (BPA-147), and the browser on a focus. */
export function useBell(api: Api, enabled = true) {
  return useQuery({ queryKey: ['bell'], queryFn: () => getBell(api), enabled });
}
