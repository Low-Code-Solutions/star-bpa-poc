import { useQuery } from '@tanstack/react-query';
import type { Api } from '@/services/apiClient';
import { getReleaseContext } from '../services/workpackService';

/** The D365 context of a Work Pack for the Confirm Work Pack screen (BPA-148). undefined while it loads, null when the read failed. */
export function useReleaseContext(api: Api, workpackNumber: string) {
  return useQuery({
    queryKey: ['workpacks', 'release-context', workpackNumber],
    queryFn: () => getReleaseContext(api, workpackNumber),
    enabled: workpackNumber !== '',
  });
}
