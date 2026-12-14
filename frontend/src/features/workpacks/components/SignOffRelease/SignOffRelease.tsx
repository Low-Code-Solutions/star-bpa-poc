import { useRef, useState } from 'react';
import { Button } from '@/components/common/Button';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import { useActivities, useDepartments } from '@/features/reference-data';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { showDate } from '@/utils/dates';
import { handOffMessage } from '@/utils/handOff';
import { useReleaseContext } from '../../hooks/useReleaseContext';
import { ChecksAside, type CheckItem } from '../ChecksAside';
import { signOffMessages, type SignOffDecision } from '../../signOffMessages';

type Details = {
  activityRef: string;
  drawingRef: string;
  departmentRef: string;
  completionDate: string;
  phases: Array<{ phase: string; manhours: string }>;
  materials: Array<{ materialRef: string; phase: string }>;
};

/** The prototype calls the Engineering phase "E&I" (as on Create and Confirm). */
const phaseName = (phase: string) => (phase === 'Engineering' ? 'E&I' : phase);

const NO_DETAILS: Details = { activityRef: '', drawingRef: '', departmentRef: '', completionDate: '', phases: [], materials: [] };

/**
 * BPA-9: the Sign off release task screen (UserTask_SignOffRelease) on the shared TaskScreenShell. The Project Engineer sees the
 * Work Pack that passed the release check, read-only, and signs off the release or declines it with a reason. The reason is
 * checked here, and again by the backend before the task completes (09 S14). The decision and the reason always start empty:
 * a Work Pack declined once and confirmed again must not arrive here with the old decline filled in.
 * BPA-146: as the prototype draws it: "Sign off Work Pack release", three buttons (Sign off release, Decline, Cancel) in place of the radio buttons, the reason always shown, and the hand-offs
 * "<WP> released. Next step: Production Planner." / "<WP> sign-off declined; back to the Time & Method Analyst. Reason: <reason>. Next step: Time & Method Analyst.". The same process variable
 * (signOffDecision) goes, and a decline still needs a reason ("Reason is required", the Story's text).
 * BPA-148 (Ahsan, 11 Dec 2026): drawn like Confirm Work Pack and docs/ui-prototype/10-Persona-Engineering-pe.html: header with the Work Pack and project, read-only blocks, the release Checks aside (read-only D365 context), then the reason and the three buttons.
 * Field spec: docs/form-specs/Form_SignOffRelease.form; variable names: the bpa.tasks write allow-list (BPA-26).
 */
export function SignOffRelease({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [workpackNumber, setWorkpackNumber] = useState('');
  const [details, setDetails] = useState<Details>(NO_DETAILS);
  const [reason, setReason] = useState('');
  // the button pressed (read at the submit that follows the click, so a ref, not state)
  const decision = useRef<SignOffDecision>('');
  const context = useReleaseContext(api, workpackNumber).data ?? null;
  const activities = useActivities(api);
  const departments = useDepartments(api);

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

  const activity = activities.find((x) => x.activityRef === details.activityRef);
  const department = departments.find((x) => x.departmentRef === details.departmentRef);
  const total = details.phases.reduce((sum, p) => sum + (Number(p.manhours) || 0), 0);
  const latest = context?.revisions[0];
  const reservedOf = (materialRef: string) => context?.reservations.find((r) => r.materialRef === materialRef);
  const reservedCount = details.materials.filter((m) => reservedOf(m.materialRef)).length;
  const allReserved = details.materials.length > 0 && reservedCount === details.materials.length;
  const checks: CheckItem[] = context
    ? [
        {
          label: 'Materials reserved',
          state: allReserved ? 'pass' : 'fail',
          detail: allReserved
            ? `All ${details.materials.length} materials reserved for the drawing`
            : `${reservedCount} of ${details.materials.length} materials reserved for the drawing`,
        },
        {
          label: 'Drawing approved',
          state: latest?.countsForRelease ? 'pass' : 'fail',
          detail: latest
            ? `${details.drawingRef} Rev ${latest.revision} is ${latest.status} (latest revision)`
            : `${details.drawingRef} has no revision`,
        },
      ]
    : [];
  const fact = (label: string, value: string) => (
    <div key={label}>
      <span>{label}</span>
      <strong>{value || '–'}</strong>
    </div>
  );

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Sign off Work Pack release"
      icon="tasks"
      subtitle={workpackNumber ? `${workpackNumber}${context?.projectName ? ` · ${context.projectName}` : ''}` : undefined}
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
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section aria-label="Work Pack details" className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> Work Pack
            </h3>
            <div className="kv-grid">
              {fact('Work Pack', workpackNumber)}
              {fact('Status', 'Draft')}
              {fact('Stage', 'Confirmed · waiting for release sign-off')}
              {fact('Estimate', `${total} h`)}
              {fact('Department', department?.departmentRef ?? details.departmentRef)}
              {fact('Date to complete', details.completionDate ? showDate(details.completionDate) : '')}
            </div>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="folder" size={18} /> Project and activity · read only from D365 F&amp;O
            </h3>
            <div className="kv-grid">
              {fact('Project', `${activity?.projectRef ?? ''}${context?.projectName ? ` ${context.projectName}` : ''}`.trim())}
              {fact('Activity', activity ? `${activity.activityRef} ${activity.activityName}` : details.activityRef)}
              {fact('Drawing', details.drawingRef)}
              {fact('Discipline', activity?.discipline ?? '')}
            </div>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="cube" size={18} /> Materials and reservations · read only from D365 F&amp;O
            </h3>
            <table className="block-table" aria-label="Materials">
              <thead>
                <tr>
                  <th scope="col">Material</th>
                  <th scope="col">Phase</th>
                  <th scope="col">Reserved for drawing</th>
                  <th scope="col">Traceability No.</th>
                </tr>
              </thead>
              <tbody>
                {details.materials.map((m, i) => {
                  const reservation = reservedOf(m.materialRef);
                  return (
                    <tr key={`${m.materialRef}-${i}`}>
                      <td>{m.materialRef}</td>
                      <td>{phaseName(m.phase)}</td>
                      <td>{context ? (reservation ? 'Yes' : 'No') : '–'}</td>
                      <td>{reservation?.traceabilityNumber ?? '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="clock" size={18} /> Estimate by phase
            </h3>
            <table className="block-table" aria-label="Phases">
              <thead>
                <tr>
                  <th scope="col">Phase</th>
                  <th scope="col">Estimated man-hours</th>
                </tr>
              </thead>
              <tbody>
                {details.phases.map((p, i) => (
                  <tr key={`${p.phase}-${i}`}>
                    <td>{phaseName(p.phase)}</td>
                    <td>{`${p.manhours} h`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <Field label="Reason (required to return or reject)">
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
          </Field>
        </div>
        {checks.length > 0 ? <ChecksAside checks={checks} /> : null}
      </div>
    </TaskScreenShell>
  );
}
