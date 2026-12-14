import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/common/Button';
import { Field } from '@/components/common/Field';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { hoursDecisionMessages, type HoursDecision } from '../../hoursDecisionMessages';
import { getHoursSubmission } from '../../services/hoursSubmissionService';
import { HoursReview, useHoursReview } from '../HoursReview';

/**
 * BPA-56, BPA-57: the Approve hours screen on the shared TaskScreenShell, for UserTask_ApproveHoursProduction and UserTask_ApproveHoursPpc; only the title differs, the group is the
 * backend's candidate group. The approver sees the hours the Timekeeper validated, read-only (they do not edit hours, Jira), and approves, returns or rejects them; Returned and Rejected
 * need a reason, checked here and again by the backend (09 S14), which also refuses the user who sent the hours (segregation of duties, ASSUMPTION; its text is shown as it is). The
 * decision starts empty: the task's read allow-list leaves the Timekeeper's decision out. The labels ("Approve", "Return", "Reject") are ASSUMPTIONs. Variable names: the bpa.tasks write
 * allow-list (hoursDecision, hoursReason).
 * BPA-148 (Ahsan, 14 Dec 2026): drawn as the prototype's approver screen (the body of Validate hours without the Amend column and the "Next round" check), a Reason box and the buttons
 * Approve, Return, Reject, Cancel in place of the radio buttons. "Return" sends the hours back to the Supervisor, as "Return to Supervisor" did.
 */
export function ApproveHours({
  api,
  taskKey,
  onDone,
  onClose,
  title,
  finalApproval = false,
}: TaskScreenProps & { title: string; finalApproval?: boolean }) {
  const [workpackNumber, setWorkpackNumber] = useState('');
  const [submissionId, setSubmissionId] = useState('');
  // the button pressed (read at the submit that follows the click, so a ref, not state)
  const decision = useRef<HoursDecision>('');
  const [reason, setReason] = useState('');
  const submission = useQuery({
    queryKey: ['hours-submission', submissionId],
    queryFn: () => getHoursSubmission(api, submissionId),
    enabled: submissionId !== '',
  });
  const review = useHoursReview(api, workpackNumber, submission.data);

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    setWorkpackNumber(task.workpackNumber ?? '');
    setSubmissionId(typeof v.hoursSubmissionId === 'string' ? v.hoursSubmissionId : '');
  }

  const press = (value: HoursDecision) => () => {
    decision.current = value;
  };

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title={title}
      icon="clock"
      subtitle={review.subtitle}
      onDone={onDone}
      onLoaded={loaded}
      check={() => hoursDecisionMessages(decision.current, reason)}
      variables={() =>
        decision.current === 'Returned' || decision.current === 'Rejected'
          ? { hoursDecision: decision.current, hoursReason: reason.trim() }
          : { hoursDecision: decision.current }
      }
      actions={
        <>
          <Button type="submit" className="button--primary" onClick={press('Approved')}>
            Approve
          </Button>
          <Button type="submit" className="button--warn" onClick={press('Returned')}>
            Return
          </Button>
          <Button type="submit" className="button--danger" onClick={press('Rejected')}>
            Reject
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <HoursReview api={api} workpackNumber={workpackNumber} review={review} deciderCheck={finalApproval}>
        <Field label="Reason (required to return or reject)">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
        </Field>
      </HoursReview>
    </TaskScreenShell>
  );
}
