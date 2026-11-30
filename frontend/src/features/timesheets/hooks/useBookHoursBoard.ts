import { useQueries, useQuery } from '@tanstack/react-query';
import type { Api } from '@/services/apiClient';
import type { TimesheetLines } from '@/types/api';
import { getTimesheetLines, listTimesheets } from '../services/timesheetService';

/**
 * The Book hours grid's data (BPA-50): the Work Pack's time sheets, then each one's lines, phases and the open week. A query key per
 * time sheet, so a save refreshes only that Worker's row (invalidate ['timesheet-lines', id]). BPA-135: also says whether it is still loading, whether a read failed
 * (the screen then shows the error state with "Try again", which reads again) and keeps the board empty then.
 */
export function useBookHoursBoard(api: Api, workpackNumber: string) {
  const sheets = useQuery({
    queryKey: ['timesheets', workpackNumber],
    queryFn: () => listTimesheets(api, workpackNumber),
    enabled: workpackNumber !== '',
  });
  const ids = (sheets.data ?? []).flatMap((s) => (s.id ? [s.id] : []));
  const lines = useQueries({
    queries: ids.map((id) => ({ queryKey: ['timesheet-lines', id], queryFn: () => getTimesheetLines(api, id) })),
  });
  const isError = sheets.isError || lines.some((q) => q.isError);
  const board: TimesheetLines[] = isError
    ? []
    : lines.flatMap((q) => (q.data ? [q.data] : [])).sort((a, b) => a.employeeRef.localeCompare(b.employeeRef));
  const isPending = !isError && (workpackNumber === '' || sheets.isPending || lines.some((q) => q.isPending));
  const refetch = () => {
    void sheets.refetch();
    lines.forEach((q) => void q.refetch());
  };
  return { board, isPending, isError, refetch };
}
