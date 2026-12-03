import { useRef, useState } from 'react';
import { Button } from '@/components/common/Button';
import { Field } from '@/components/common/Field';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { showDate } from '@/utils/dates';
import { handOffMessage } from '@/utils/handOff';
import { signOffMessages, type SignOffDecision } from '../../signOffMessages';

type Details = {
  activityRef: string;
  drawingRef: string;
  departmentRef: string;
  completionDate: string;
  phases: Array<{ phase: string; manhours: string }>;
  materials: Array<{ materialRef: string; phase: string }>;
};

const NO_DETAILS: Details = { activityRef: '', drawingRef: '', departmentRef: '', completionDate: '', phases: [], materials: [] };

/**
 * BPA-9: the Sign off release task screen (UserTask_SignOffRelease) on the shared TaskScreenShell. The Project Engineer sees the
 * Work Pack that passed the release check, read-only, and signs off the release or declines it with a reason. The reason is
 * checked here, and again by the backend before the task completes (09 S14). The decision and the reason always start empty:
 * a Work Pack declined once and confirmed again must not arrive here with the old decline filled in.
 * BPA-146: as the prototype draws it: "Sign off Work Pack release", three buttons (Sign off release, Decline, Cancel) in place of the radio buttons, the reason always shown, and the hand-offs
 * "<WP> released. Next step: Production Planner." / "<WP> sign-off declined; back to the Time & Method Analyst. Reason: <reason>. Next step: Time & Method Analyst.". The same process variable
 * (signOffDecision) goes, and a decline still needs a reason ("Reason is required", the Story's text).
 * Field spec: docs/form-specs/Form_SignOffRelease.form; variable names: the bpa.tasks write allow-list (BPA-26).
 */
export function SignOffRelease({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [workpackNumber, setWorkpackNumber] = useState('');
  const [details, setDetails] = useState<Details>(NO_DETAILS);
  const [reason, setReason] = useState('');
  // the button pressed (read at the submit that follows the click, so a ref, not state)
  const decision = useRef<SignOffDecision>('');

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    setWorkpackNumber(task.workpackNumber ?? '');
    setDetails({
      activityRef: text(v.activityRef),
      drawingRef: text(v.drawingRef),
      departmentRef: text(v.departmentRef),
      completionDate: text(v.completionDate),
      phases: Array.isArray(v.phases)
        ? v.phases.map((p: { phase?: unknown; manhours?: unknown }) => ({
            phase: text(p.phase),
            manhours: String(p.manhours ?? ''),
          }))
        : [],
      materials: Array.isArray(v.materials)
        ? v.materials.map((m: { materialRef?: unknown; phase?: unknown }) => ({
            materialRef: text(m.materialRef),
            phase: text(m.phase),
          }))
        : [],
    });
  }

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Sign off Work Pack release"
      onDone={onDone}
      onLoaded={loaded}
      check={() => signOffMessages(decision.current, reason)}
      variables={() =>
        decision.current === 'Declined'
          ? { signOffDecision: 'Declined', declineReason: reason.trim() }
          : { signOffDecision: decision.current }
      }
      doneMessage={() =>
        decision.current === 'Declined'
          ? handOffMessage(
              `${workpackNumber} sign-off declined; back to the Time & Method Analyst. Reason: ${reason.trim()}.`,
              'time-method-analyst',
            )
          : handOffMessage(`${workpackNumber} released.`, 'production-planner')
      }
      actions={
        <>
          <Button
            type="submit"
            className="button--primary"
            onClick={() => {
              decision.current = 'Approved';
            }}
          >
            Sign off release
          </Button>
          <Button
            type="submit"
            className="button--warn"
            onClick={() => {
              decision.current = 'Declined';
            }}
          >
            Decline
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <section aria-label="Work Pack details" className="context-panel block">
        <h3 className="block__title">Work Pack</h3>
        <label className="field field--number">
          Workpack number
          <input value={workpackNumber} readOnly />
        </label>
        <dl>
          <dt>Activity</dt>
          <dd>{details.activityRef}</dd>
          <dt>Drawing</dt>
          <dd>{details.drawingRef}</dd>
          <dt>Department</dt>
          <dd>{details.departmentRef}</dd>
          <dt>Date to complete</dt>
          <dd>{showDate(details.completionDate)}</dd>
        </dl>
        <table className="sign-table">
          <caption>Phases</caption>
          <thead>
            <tr>
              <th scope="col">Phase</th>
              <th scope="col">Man hours</th>
            </tr>
          </thead>
          <tbody>
            {details.phases.map((p, i) => (
              <tr key={`${p.phase}-${i}`}>
                <td>{p.phase}</td>
                <td>{p.manhours}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="sign-table">
          <caption>Materials</caption>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">Phase</th>
            </tr>
          </thead>
          <tbody>
            {details.materials.map((m, i) => (
              <tr key={`${m.materialRef}-${i}`}>
                <td>{m.materialRef}</td>
                <td>{m.phase}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <Field label="Reason (required to return or reject)">
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      </Field>
    </TaskScreenShell>
  );
}
