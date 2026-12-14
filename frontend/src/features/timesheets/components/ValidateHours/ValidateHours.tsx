import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Field } from '@/components/common/Field';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import type { HoursSubmissionLine } from '@/types/api';
import { showDate } from '@/utils/dates';
import { hoursDecisionMessages, type HoursDecision } from '../../hoursDecisionMessages';
import { lineMessages } from '../../lineMessages';
import { HoursReview, useHoursReview } from '../HoursReview';
import { amendLine, getHoursSubmission } from '../../services/hoursSubmissionService';

/**
 * BPA-53: the Validate hours task screen (UserTask_ValidateHours) on the shared TaskScreenShell. The Timekeeper sees the hours the Supervisor sent for the
 * Work Pack (read through GET /api/v1/hours-submissions/{id}; the task gives the id as hoursSubmissionId), may amend a line's hours on request with a
 * reason (at most 250 characters, FRD-5-12 §5.12.5.5; the backend checks the budget again and its message is shown as it is), and validates the hours
 * or returns them with a reason. The decision and the reason are checked here and again by the backend (09 S14). Variable names: the bpa.tasks
 * write allow-list (hoursDecision, hoursReason).
 * BPA-148 (Ahsan, 14 Dec 2026): drawn as the prototype's Timekeeper screen: header with the Work Pack and the work date, the Hours block (Badge No., Worker, Position, Phase, Hours),
 * the read-only Work Pack, Project and activity, Drawing revisions and Materials blocks, the Checks aside, one Reason box and four buttons (Validate, Return to Supervisor, Amend hours,
 * Cancel) in place of the radio buttons. "Amend hours" shows an Amend button on each line. Texts that are not in the story are ASSUMPTIONs.
 */
export function ValidateHours({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [workpackNumber, setWorkpackNumber] = useState('');
  const [submissionId, setSubmissionId] = useState('');
  // the button pressed (read at the submit that follows the click, so a ref, not state)
  const decision = useRef<HoursDecision>('');
  const [reason, setReason] = useState('');
  const [amendMode, setAmendMode] = useState(false);
  const [amending, setAmending] = useState<HoursSubmissionLine | null>(null);
  const [hours, setHours] = useState('');
  const [amendReason, setAmendReason] = useState('');
  const [amendMessages, setAmendMessages] = useState<string[]>([]);
  const queryClient = useQueryClient();
  const submission = useQuery({
    queryKey: ['hours-submission', submissionId],
    queryFn: () => getHoursSubmission(api, submissionId),
    enabled: submissionId !== '',
  });

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    setWorkpackNumber(task.workpackNumber ?? '');
    setSubmissionId(typeof v.hoursSubmissionId === 'string' ? v.hoursSubmissionId : '');
  }

  function startAmend(line: HoursSubmissionLine) {
    setAmending(line);
    setHours(String(line.hours));
    setAmendReason('');
    setAmendMessages([]);
  }

  async function saveAmendment() {
    if (!amending) {
      return;
    }
    const found = lineMessages(hours, '', '');
    if (amendReason.trim() === '') {
      found.push('Reason is required');
    } else if (amendReason.trim().length > 250) {
      found.push('Reason can be at most 250 characters');
    }
    setAmendMessages(found);
    if (found.length > 0) {
      return;
    }
    const result = await amendLine(api, amending.id, { hours: Number(hours), reason: amendReason.trim() });
    if (result.ok) {
      await queryClient.invalidateQueries({ queryKey: ['hours-submission', submissionId] });
      setAmending(null);
    } else {
      setAmendMessages([result.detail ?? `The amendment could not be saved (${result.status})`]);
    }
  }

  const review = useHoursReview(api, workpackNumber, submission.data);

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Validate hours"
      icon="clock"
      subtitle={review.subtitle}
      onDone={onDone}
      onLoaded={loaded}
      check={() => hoursDecisionMessages(decision.current, reason)}
      variables={() =>
        decision.current === 'Returned'
          ? { hoursDecision: 'Returned', hoursReason: reason.trim() }
          : { hoursDecision: decision.current }
      }
      actions={
        <>
          <Button
            type="submit"
            className="button--primary"
            onClick={() => {
              decision.current = 'Validated';
            }}
          >
            Validate
          </Button>
          <Button
            type="submit"
            className="button--warn"
            onClick={() => {
              decision.current = 'Returned';
            }}
          >
            Return to Supervisor
          </Button>
          <Button onClick={() => setAmendMode((on) => !on)}>Amend hours</Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <HoursReview
        api={api}
        workpackNumber={workpackNumber}
        review={review}
        nextRound
        onAmend={amendMode ? startAmend : undefined}
        amend={
          amending && (
            <section
              aria-label="Amend hours"
              className="context-panel"
              // Enter in a field must not submit the task form
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
                  e.preventDefault();
                }
              }}
            >
              <h3>{`${amending.badgeNo} ${showDate(amending.workDate)} ${amending.phase}`}</h3>
              <ErrorMessage messages={amendMessages} />
              <Field label="Hours" className="field--number">
                <input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} />
              </Field>
              <Field label="Reason for amending">
                <input value={amendReason} onChange={(e) => setAmendReason(e.target.value)} />
              </Field>
              <Button className="button--primary" onClick={() => void saveAmendment()}>
                Save amendment
              </Button>
              <Button onClick={() => setAmending(null)}>Cancel</Button>
            </section>
          )
        }
      >
        <Field label="Reason (required to return or reject)">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
        </Field>
      </HoursReview>
    </TaskScreenShell>
  );
}
