import { useQuery } from '@tanstack/react-query';
import type { Api } from '@/services/apiClient';
import { listFmsHoursExports } from '../services/fmsHoursExportService';

/** The weekly FMS files with their hand-off and completion report (BPA-148). */
export function useFmsHoursExports(api: Api) {
  return useQuery({ queryKey: ['fms-hours-exports'], queryFn: () => listFmsHoursExports(api) });
}
