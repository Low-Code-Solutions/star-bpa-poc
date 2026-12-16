import { useState } from 'react';
import { Button } from '@/components/common/Button';
import { Field } from '@/components/common/Field';
import {
  ActivitySelect,
  DepartmentSelect,
  DrawingSelect,
  MaterialSelect,
  useActivities,
  useDepartments,
  useDrawings,
  useMaterials,
} from '@/features/reference-data';
import type { Api } from '@/services/apiClient';
import { PHASES } from '@/utils/constants';
import { showDate } from '@/utils/dates';
import { WorkPackForm, workPackChecks } from '../WorkPackForm';
import type { WorkPackFormState } from '../../hooks/useWorkPackForm';
import type { MaterialRow, PhaseRow } from '../../workpacks.types';

/**
 * The Work Pack's editable fields, shared by Create Work Pack (BPA-6) and Confirm Workpack (BPA-23): activity with its read-only
 * context panel (D17), drawing, phases and man hours, materials with a phase from the entered phases (D16), department and
 * date to complete. Field spec: docs/form-specs/Form_CreateWorkPack.form and Form_ConfirmWorkPack.form.
 */
export function WorkPackFields({ api, state, variant }: { api: Api; state: WorkPackFormState; variant?: 'create' | 'confirm' }) {
  const [discipline, setDiscipline] = useState('');
  const activities = useActivities(api);
  const drawings = useDrawings(api);
  const materialList = useMaterials(api);
  const departments = useDepartments(api);
  const { form, projectRef, setActivityRef, setDrawingRef, setDepartmentRef, setCompletionDate, setPhases, setMaterials } = state;

  const activity = activities.find((a) => a.activityRef === form.activityRef);
  // BPA-78: a request started for a project takes only that project's activities; one started before BPA-78 (no projectRef) shows them all.
  const offered = projectRef ? activities.filter((a) => a.projectRef === projectRef) : activities;
  // D16: a material's phase is one of this Work Pack's phases.
  const enteredPhases = PHASES.filter((p) => form.phases.some((row) => row.phase === p));

  const setPhase = (i: number, change: Partial<PhaseRow>) =>
    setPhases((rows) => rows.map((row, n) => (n === i ? { ...row, ...change } : row)));
  const setMaterial = (i: number, change: Partial<MaterialRow>) =>
    setMaterials((rows) => rows.map((row, n) => (n === i ? { ...row, ...change } : row)));

  const correcting = variant === 'create'; // BPA-148 (16 Dec 2026): a Create Work Pack task that comes back for a correction is drawn by the same WorkPackForm as a new request

  const create = variant !== undefined; // the prototype's block layout (Create Work Pack and Confirm Work Pack)
  const title = (text: string) => (create ? <h3 className="block__title">{text}</h3> : null);
  const phasesLegend = create ? <h3 className="block__title">Estimate by phase (man-hours)</h3> : 'Phases and man hours';
  const materialsLegend = create ? <h3 className="block__title">Materials (one phase per material)</h3> : 'Materials';

  const projectLine = projectRef ? <p>Project: {projectRef}</p> : null;
  const activityField = (
    <Field label="Project activity">
      <ActivitySelect activities={offered} value={form.activityRef} onChange={setActivityRef} />
    </Field>
  );
  const contextPanel = (
    <section aria-label="Activity context" className="context-panel">
      {title('Activity · read only from D365 F&O')}
      {create && !activity ? (
        <p className="block__hint">Choose an activity to see its project, Job Code, WBS, FAC and baseline</p>
      ) : null}
      <dl>
        <dt>Project</dt>
        <dd>{activity?.projectRef ?? ''}</dd>
        <dt>Job Code</dt>
        <dd>{activity?.jobCodeRef ?? ''}</dd>
        <dt>WBS</dt>
        <dd>{activity?.wbsRef ?? ''}</dd>
        <dt>Activity</dt>
        <dd>{activity ? `${activity.activityRef} ${activity.activityName}` : ''}</dd>
        <dt>FAC CRPO</dt>
        <dd>{activity?.facCrpo ?? ''}</dd>
        <dt>FAC Type</dt>
        <dd>{activity?.facType ?? ''}</dd>
        <dt>FAC Name</dt>
        <dd>{activity?.facName ?? ''}</dd>
        <dt>Discipline</dt>
        <dd>{activity?.discipline ?? ''}</dd>
        <dt>Baseline start</dt>
        <dd>{showDate(activity?.baselineStart)}</dd>
        <dt>Baseline end</dt>
        <dd>{showDate(activity?.baselineEnd)}</dd>
        <dt>Budgeted units</dt>
        <dd>{activity?.budgetedUnits === undefined ? '' : String(activity.budgetedUnits)}</dd>
      </dl>
    </section>
  );
  const drawingField = (
    <Field label="Drawing">
      <DrawingSelect drawings={drawings} value={form.drawingRef} onChange={setDrawingRef} />
    </Field>
  );
  const phasesGroup = (
    <fieldset className={create ? 'line-group line-group--flat' : 'line-group'}>
      <legend>{phasesLegend}</legend>
      {form.phases.map((row, i) => (
        <div key={i} className="line">
          <select aria-label={`Phase ${i + 1}`} value={row.phase} onChange={(e) => setPhase(i, { phase: e.target.value })}>
            <option value="" />
            {PHASES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <input
            aria-label={`Man hours ${i + 1}`}
            type="number"
            inputMode="decimal"
            value={row.manhours}
            onChange={(e) => setPhase(i, { manhours: e.target.value })}
          />
        </div>
      ))}
      <Button onClick={() => setPhases((rows) => [...rows, { phase: '', manhours: '' }])}>Add phase</Button>
    </fieldset>
  );
  const materialsGroup = (
    <fieldset className={create ? 'line-group line-group--flat' : 'line-group'}>
      <legend>{materialsLegend}</legend>
      {form.materials.map((row, i) => (
        <div key={i} className="line">
          <MaterialSelect
            aria-label={`Material ${i + 1}`}
            materials={materialList}
            value={row.materialRef}
            onChange={(materialRef) => setMaterial(i, { materialRef })}
          />
          <select
            aria-label={`Material ${i + 1} phase`}
            value={row.phase}
            onChange={(e) => setMaterial(i, { phase: e.target.value })}
          >
            <option value="" />
            {enteredPhases.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      ))}
      <Button onClick={() => setMaterials((rows) => [...rows, { materialRef: '', phase: '' }])}>Add material</Button>
    </fieldset>
  );
  const departmentField = (
    <Field label="Department">
      <DepartmentSelect departments={departments} value={form.departmentRef} onChange={setDepartmentRef} />
    </Field>
  );
  const dateField = (
    <Field label="Date to complete">
      <input type="date" value={form.completionDate} min={state.today} onChange={(e) => setCompletionDate(e.target.value)} />
    </Field>
  );

  if (correcting) {
    return (
      <WorkPackForm
        api={api}
        projectRef={projectRef}
        onProject={() => undefined}
        projectLocked
        discipline={discipline}
        onDiscipline={setDiscipline}
        activityRef={form.activityRef}
        onActivity={setActivityRef}
        drawingRef={form.drawingRef}
        onDrawing={setDrawingRef}
        departmentRef={form.departmentRef}
        onDepartment={setDepartmentRef}
        completionDate={form.completionDate}
        onDate={setCompletionDate}
        today={state.today}
        phases={form.phases}
        setPhases={setPhases}
        materials={form.materials}
        setMaterials={setMaterials}
        checks={workPackChecks({
          projectRef,
          discipline,
          activityRef: form.activityRef,
          drawingRef: form.drawingRef,
          phases: form.phases,
          materials: form.materials,
          completionDate: form.completionDate,
          today: state.today,
        })}
      />
    );
  }

  if (create) {
    // BPA-146: the prototype's layout: the blocks on the left, the live "Checks" on the right. The Stories' fields and texts are unchanged.
    return (
      <div className="create-grid create-grid--single">
        <div className="create-grid__blocks">
          <section className="block">
            {title('Work Pack')}
            {projectLine}
            {activityField}
            {drawingField}
            {departmentField}
            {dateField}
          </section>
          {contextPanel}
          <section className="block">{phasesGroup}</section>
          <section className="block">{materialsGroup}</section>
        </div>
      </div>
    );
  }

  return (
    <>
      {projectLine}
      {activityField}
      {contextPanel}
      {drawingField}
      {phasesGroup}
      {materialsGroup}
      {departmentField}
      {dateField}
    </>
  );
}
