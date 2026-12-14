import type { TaskScreenProps } from '@/features/tasks/tasks.types';
import { ApproveHours } from '../ApproveHours';

/** BPA-57: the PPC Team's final approval (UserTask_ApproveHoursPpc); the screen itself is the shared ApproveHours. BPA-148: headed "Final approval of hours" with the check "Decider not an earlier decider", as the prototype. */
export function ApproveHoursPpc(props: TaskScreenProps) {
  return <ApproveHours {...props} title="Final approval of hours" finalApproval />;
}
