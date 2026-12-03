import { useBusinessDate } from '@/features/reference-data';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';

const GROUP = 'production-team';

/** A scheduled Work Pack that waits for its assignment file. */
export type FileEntry = { workpackNumber: string; projectRef: string; plannedStartDate: string; overdue: boolean };

/**
 * The Production Team's Work Packs that wait for an assignment file (BPA-146, decision of Ahsan, 4 Dec 2026: they are rows of the one My tasks table). There is no Camunda user task for the file (BPA-12,
 * D58: the process waits for the file's message), so they are read from the Work Pack list, which holds the user's projects only (BPA-79), not from the task API. A Work Pack waits when it is Released or
 * In Progress, has a planned start and has no assignment state or "AwaitingFile"; it is overdue when the planned start is before the business date (ASSUMPTION: the Stories give no overdue rule).
 * Nothing is read for another group.
 */
export function useAssignmentFileEntries(api: Api, groups: string[]) {
  const enabled = groups.includes(GROUP);
  const list = useWorkPackList(api, {}, enabled);
  const today = useBusinessDate(api);
  const entries: FileEntry[] = enabled
    ? (list.data ?? [])
        .filter(
          (w) =>
            (w.status === 'Released' || w.status === 'In Progress') &&
            !!w.plannedStartDate &&
            (w.assignmentState == null || w.assignmentState === 'AwaitingFile'),
        )
        .map((w) => ({
          workpackNumber: w.workpackNumber,
          projectRef: w.projectRef,
          plannedStartDate: w.plannedStartDate as string,
          overdue: today !== undefined && (w.plannedStartDate as string) < today,
        }))
    : [];
  return {
    entries,
    /** the read is still on its way (or the business date, which decides "overdue") */
    isPending: enabled && (list.data === undefined || today === undefined) && !list.isError,
    isError: enabled && (list.isError || list.data === null),
  };
}
