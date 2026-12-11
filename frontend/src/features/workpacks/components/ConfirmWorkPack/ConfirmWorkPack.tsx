import { useState } from 'react';
import { Button } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { useActivities, useDepartments, useDrawings, useMaterials } from '@/features/reference-data';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { showDate } from '@/utils/dates';
import { useReleaseContext } from '../../hooks/useReleaseContext';
import { useWorkPackForm } from '../../hooks/useWorkPackForm';
import { ChecksAside, type CheckItem } from '../ChecksAside';
import { WorkPackFields } from '../WorkPackFields';

/** The prototype calls the Engineering phase "E&I" (see NewWorkPack); the screen shows that name. */
const phaseName = (phase: string) => (phase === 'Engineering' ? 'E&I' : phase);

/**
 * BPA-23: the Confirm Workpack task screen (UserTask_ConfirmWorkPack) on the shared TaskScreenShell. The Draft Work Pack is editable with the same fields and field checks as at creation (D21, S14); the
 * save step re-checks them and owns the cross-field rules (D16, D74, D56). The saved material lines come with their ids, which go back unchanged so the correction updates them in place (data model A4, F13).
 * Shows the latest return reason (D51). Field spec: docs/form-specs/Form_ConfirmWorkPack.form; variable names: the bpa.tasks write allow-list (BPA-26).
 * BPA-148 (Ahsan, 11 Dec 2026): as docs/ui-prototype/10-Persona-PPC-tma.html draws it: the Draft is shown read only in blocks (Work Pack, Project and activity, Drawing revisions, Materials and reservations,
 * Estimate by phase) with the release Checks (materials reserved, drawing approved) from the read-only D365 context (GET /api/v1/workpacks/{n}/release-context); "Correct Draft" opens the same editable form as
 * before, and "Confirm Work Pack" completes the task with what the form holds (corrected or not), as it always did. The prototype's "created as Draft" banner is not drawn: nothing here tells the screen how it was reached.
 */
export function ConfirmWorkPack({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const state = useWorkPackForm(api);
  const [workpackNumber, setWorkpackNumber] = useState('');
  const [returnReason, setReturnReason] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const context = useReleaseContext(api, workpackNumber).data ?? null;
  const activities = useActivities(api);
  const drawings = useDrawings(api);
  const materials = useMaterials(api);
  const departments = useDepartments(api);

  function loaded(task: Task) {
    setWorkpackNumber(task.workpackNumber ?? '');
    setReturnReason(task.confirmMessage ?? null);
    state.prefill(task);
  }

  const { form } = state;
  const activity = activities.find((a) => a.activityRef === form.activityRef);
  const drawing = drawings.find((d) => d.drawingRef === form.drawingRef);
  const department = departments.find((d) => d.departmentRef === form.departmentRef);
  const total = form.phases.reduce((sum, p) => sum + (Number(p.manhours) || 0), 0);
  const latest = context?.revisions[0];
  const reservedOf = (materialRef: string) => context?.reservations.find((r) => r.materialRef === materialRef);
  const reservedCount = form.materials.filter((m) => reservedOf(m.materialRef)).length;
  const checks: CheckItem[] = context
    ? [
        {
          label: 'Materials reserved',
          state: form.materials.length > 0 && reservedCount === form.materials.length ? 'pass' : 'fail',
          detail:
            form.materials.length > 0 && reservedCount === form.materials.length
              ? `All ${form.materials.length} materials reserved for the drawing`
              : `${reservedCount} of ${form.materials.length} materials reserved for the drawing`,
        },
        {
          label: 'Drawing approved',
          state: latest?.countsForRelease ? 'pass' : 'fail',
          detail: latest
            ? `${form.drawingRef} Rev ${latest.revision} is ${latest.status} (latest revision)${latest.countsForRelease ? '' : ': not approved for release'}`
            : `${form.drawingRef} has no revision`,
        },
      ]
    : [];
  // BPA-148 (Ahsan, 11 Dec 2026): the failed release checks are also drawn in the Returned banner's style, with the texts of the release check (BPA-8).
  const failedChecks = checks
    .filter((c) => c.state === 'fail')
    .map((c) =>
      c.label === 'Materials reserved'
        ? 'Materials are not reserved for this Workpack'
        : 'Drawing is not approved (IFC or As-Built required)',
    );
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
      title="Confirm Work Pack"
      icon="tasks"
      subtitle={workpackNumber ? `${workpackNumber}${context?.projectName ? ` · ${context.projectName}` : ''}` : undefined}
      onDone={onDone}
      doneMessage={() => 'WorkPack Created Successfully'} // BPA-148 (Ahsan, 11 Dec 2026)
      onLoaded={loaded}
      check={state.check}
      variables={state.variables}
      actions={
        <>
          <Button type="submit" className="button--primary">
            Confirm Work Pack
          </Button>
          <Button onClick={() => setCorrecting((c) => !c)}>{correcting ? 'Back to the Draft' : 'Correct Draft'}</Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      {!returnReason && failedChecks.length > 0 && (
        <section aria-label="Release checks" className="notice notice--return">
          {failedChecks.map((reason) => (
            <p key={reason}>
              <span className="notice__label">Check:</span> <span>{reason}</span>
            </p>
          ))}
        </section>
      )}
      {returnReason && (
        <section aria-label="Return reason" className="notice notice--return">
          <p>
            <span className="notice__label">Returned:</span> <span>{returnReason}</span>
          </p>
        </section>
      )}
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> Work Pack
            </h3>
            <div className="kv-grid">
              {fact('Work Pack', workpackNumber)}
              {fact('Status', 'Draft')}
              {fact('Stage', 'Draft · to confirm')}
              {fact('Estimate', `${total} h`)}
              {fact('Department', department?.departmentRef ?? form.departmentRef)}
              {fact('Date to complete', form.completionDate ? showDate(form.completionDate) : '')}
            </div>
          </section>
          {correcting ? (
            <section className="block">
              <h3 className="block__title">
                <Icon name="wp" size={18} /> Correct the Draft
              </h3>
              <WorkPackFields api={api} state={state} variant="confirm" />
            </section>
          ) : (
            <>
              <section className="block">
                <h3 className="block__title">
                  <Icon name="folder" size={18} /> Project and activity · read only from D365 F&amp;O
                </h3>
                <div className="kv-grid">
                  {fact(
                    'Project',
                    `${activity?.projectRef ?? ''}${context?.projectName ? ` ${context.projectName}` : ''}`.trim(),
                  )}
                  {fact('Job Code', activity?.jobCodeRef ?? '')}
                  {fact('WBS', activity?.wbsRef ?? '')}
                  {fact('Activity', activity ? `${activity.activityRef} ${activity.activityName}` : form.activityRef)}
                  {fact('FAC CRPO', activity?.facCrpo ?? '')}
                  {fact('FAC Type · Name', [activity?.facType, activity?.facName].filter(Boolean).join(' · '))}
                  {fact('Discipline', activity?.discipline ?? '')}
                  {fact('CBS', context?.cbsCode ?? '')}
                  {fact(
                    'Baseline',
                    activity?.baselineStart ? `${showDate(activity.baselineStart)} – ${showDate(activity.baselineEnd)}` : '',
                  )}
                  {fact('Budgeted units', activity?.budgetedUnits === undefined ? '' : String(activity.budgetedUnits))}
                </div>
              </section>
              {context ? (
                <section className="block">
                  <h3 className="block__title">
                    <Icon name="folder" size={18} /> Drawing revisions · read only from D365 Document Control
                  </h3>
                  <table className="block-table" aria-label="Drawing revisions">
                    <thead>
                      <tr>
                        <th>Revision</th>
                        <th>Status</th>
                        <th>Registered</th>
                        <th>Counts for release</th>
                      </tr>
                    </thead>
                    <tbody>
                      {context.revisions.length === 0 ? (
                        <tr>
                          <td colSpan={4}>{`${form.drawingRef} has no revision`}</td>
                        </tr>
                      ) : (
                        context.revisions.map((r, i) => (
                          <tr key={r.revision}>
                            <td>{`${form.drawingRef} Rev ${r.revision}${i === 0 ? ' (latest)' : ''}`}</td>
                            <td>{r.status}</td>
                            <td>{showDate(r.registeredAt)}</td>
                            <td>{r.countsForRelease ? 'Yes · approved' : 'No'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  {drawing ? <p className="block__hint">{`${drawing.drawingRef} ${drawing.title}`}</p> : null}
                </section>
              ) : null}
              <section className="block">
                <h3 className="block__title">
                  <Icon name="cube" size={18} /> Materials and reservations · read only from D365 F&amp;O
                </h3>
                <table className="block-table" aria-label="Materials and reservations">
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th>Phase</th>
                      <th>Reserved for drawing</th>
                      <th>Traceability No.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.materials.map((m, i) => {
                      const reservation = reservedOf(m.materialRef);
                      const known = materials.find((x) => x.materialRef === m.materialRef);
                      return (
                        <tr key={m.id ?? i}>
                          <td title={known?.description}>{m.materialRef}</td>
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
                <table className="block-table" aria-label="Estimate by phase">
                  <thead>
                    <tr>
                      <th>Phase</th>
                      <th>Estimated man-hours</th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.phases.map((p, i) => (
                      <tr key={i}>
                        <td>{phaseName(p.phase)}</td>
                        <td>{`${p.manhours} h`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          )}
        </div>
        {checks.length > 0 ? <ChecksAside checks={checks} /> : null}
      </div>
    </TaskScreenShell>
  );
}
