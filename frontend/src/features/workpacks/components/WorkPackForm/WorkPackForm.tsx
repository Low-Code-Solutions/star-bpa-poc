import { useEffect, useMemo } from 'react';
import { Button } from '@/components/common/Button';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import {
  ActivitySelect,
  DrawingSelect,
  MaterialSelect,
  useActivities,
  useDrawings,
  useMaterials,
} from '@/features/reference-data';
import { useMyProjects } from '@/features/projects';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';
import { completionBaselineMessage } from '../../fieldMessages';
import { useWorkPackList } from '../../hooks/useWorkPackList';
import type { MaterialRow, PhaseRow } from '../../workpacks.types';
import { ChecksAside, type CheckItem } from '../ChecksAside';

/**
 * The phases of the estimate block, in the prototype's order (docs/ui-prototype/10-Persona-PPC-tma.html, Create Work Pack). "E&I" is the prototype's name of the phase the data model calls Engineering
 * (ASSUMPTION, Build Lead, 11 Dec 2026), so the screen shows E&I and holds and sends Engineering.
 */
export const PHASE_OPTIONS = [
  { value: 'Cutting', label: 'Cutting' },
  { value: 'Welding', label: 'Welding' },
  { value: 'Finishing', label: 'Finishing' },
  { value: 'Engineering', label: 'E&I' },
];
/** The only departments the screen offers (Ahsan, 16 Dec 2026): Fabrication and Erection, both seeded as department refs. */
export const DEPARTMENTS = ['Fabrication', 'Erection'];
const phaseLabel = (value: string) => PHASE_OPTIONS.find((p) => p.value === value)?.label ?? value;

type Props = {
  api: Api;
  projectRef: string;
  onProject: (projectRef: string) => void;
  /** a request already started for a project (Correct Draft): the project is shown and cannot change */
  projectLocked?: boolean;
  discipline: string;
  onDiscipline: (discipline: string) => void;
  activityRef: string;
  onActivity: (activityRef: string) => void;
  drawingRef: string;
  onDrawing: (drawingRef: string) => void;
  departmentRef: string;
  onDepartment: (departmentRef: string) => void;
  completionDate: string;
  onDate: (date: string) => void;
  today?: string;
  phases: PhaseRow[];
  setPhases: (update: (rows: PhaseRow[]) => PhaseRow[]) => void;
  materials: MaterialRow[];
  setMaterials: (update: (rows: MaterialRow[]) => MaterialRow[]) => void;
  /** the save was tried: empty required fields are drawn in error */
  tried?: boolean;
  checks: CheckItem[];
};

/**
 * BPA-148 (Ahsan, 16 Dec 2026): the one layout of the Create Work Pack screen, used by "Create Work Pack" (`/workpacks/new`) and by the same task when it comes back for a correction, so a re-edit looks the same.
 * Blocks, in order: Work Pack (Project, Discipline, Activity, Drawing, Department, Date to complete), Activity read only from D365 F&O, Estimate by phase, Materials, and the live Checks.
 * Discipline lists every discipline of the user's activities even with no project chosen; a project narrows it, and choosing an activity with no project chooses its project. A phase can be used once; a phase line
 * and a material line each have Remove. The state belongs to the caller.
 */
export function WorkPackForm(p: Props) {
  const { api, projectRef, discipline, activityRef, phases, materials, tried } = p;
  const projects = useMyProjects(api);
  const activities = useActivities(api);
  const drawings = useDrawings(api);
  const materialList = useMaterials(api);
  const workPacks = useWorkPackList(api, {});

  const names = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of Array.isArray(workPacks.data) ? workPacks.data : []) if (w.projectName) m.set(w.projectRef, w.projectName);
    return m;
  }, [workPacks.data]);
  const projectText = (ref: string) => (names.get(ref) ? `${ref} ${names.get(ref)}` : ref);

  // A Work Pack is made for an activity, so only a project that has activities is offered (ASSUMPTION; a project with none cannot take a Work Pack yet).
  const mine = useMemo(() => {
    const refs = (projects.data ?? []).map((x) => x.projectRef).filter((r) => activities.some((a) => a.projectRef === r));
    return projectRef && !refs.includes(projectRef) ? [...refs, projectRef] : refs;
  }, [projects.data, activities, projectRef]);
  const scope = useMemo(
    () =>
      activities.filter((a) => (projectRef ? a.projectRef === projectRef : p.projectLocked ? true : mine.includes(a.projectRef))), // a request with no project (one started before BPA-78) takes every activity
    [activities, mine, projectRef, p.projectLocked],
  );
  const disciplines = useMemo(() => [...new Set(scope.map((a) => a.discipline).filter((d): d is string => !!d))].sort(), [scope]);
  const offered = scope.filter((a) => !discipline || a.discipline === discipline);
  const activity = activities.find((a) => a.activityRef === activityRef);

  const { onProject, onDiscipline } = p;
  useEffect(() => {
    if (!projectRef && !p.projectLocked && mine.length === 1) onProject(mine[0]);
  }, [mine, projectRef, p.projectLocked, onProject]);
  useEffect(() => {
    if (activity && !discipline && activity.discipline) onDiscipline(activity.discipline); // a saved activity (Correct Draft) shows its discipline
  }, [activity, discipline, onDiscipline]);

  const err = (bad: boolean) => (tried && bad ? ' field--error' : '');
  const chosen = phases.map((r) => r.phase).filter(Boolean);
  const setPhase = (i: number, change: Partial<PhaseRow>) =>
    p.setPhases((rows) => rows.map((r, n) => (n === i ? { ...r, ...change } : r)));
  const setMaterial = (i: number, change: Partial<MaterialRow>) =>
    p.setMaterials((rows) => rows.map((r, n) => (n === i ? { ...r, ...change } : r)));
  const entered = PHASE_OPTIONS.filter((o) => chosen.includes(o.value));

  function chooseProject(next: string) {
    p.onProject(next);
    const inProject = activities.filter((a) => a.projectRef === next);
    if (discipline && !inProject.some((a) => a.discipline === discipline)) p.onDiscipline('');
    if (activity && activity.projectRef !== next) p.onActivity('');
  }
  function chooseActivity(next: string) {
    p.onActivity(next);
    const a = activities.find((x) => x.activityRef === next);
    if (a && !projectRef) p.onProject(a.projectRef);
  }

  return (
    <div className="create-grid">
      <div className="create-grid__blocks">
        <section className="block">
          <h3 className="block__title">
            <Icon name="wp" size={18} /> Work Pack
          </h3>
          <div className="fields-grid fields-grid--three">
            <Field label="Project">
              <select
                className={err(!projectRef)}
                value={projectRef}
                disabled={p.projectLocked}
                onChange={(e) => chooseProject(e.target.value)}
              >
                <option value="" />
                {mine.map((ref) => (
                  <option key={ref} value={ref}>
                    {projectText(ref)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Discipline">
              <select
                className={err(!discipline)}
                value={discipline}
                onChange={(e) => {
                  p.onDiscipline(e.target.value);
                  p.onActivity('');
                }}
              >
                <option value="" />
                {disciplines.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Activity">
              <ActivitySelect
                className={err(!activityRef).trim()}
                activities={offered}
                value={activityRef}
                onChange={chooseActivity}
                disabled={!discipline && !projectRef && !p.projectLocked}
              />
              {discipline || projectRef || p.projectLocked ? null : (
                <small className="field__help">Choose a project or discipline first</small>
              )}
            </Field>
            <Field label="Drawing">
              <DrawingSelect
                className={err(!p.drawingRef).trim()}
                drawings={drawings}
                value={p.drawingRef}
                onChange={p.onDrawing}
              />
            </Field>
            <Field label="Department">
              <select value={p.departmentRef} onChange={(e) => p.onDepartment(e.target.value)}>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date to complete">
              <input
                type="date"
                className={err(!p.completionDate).trim()}
                value={p.completionDate}
                min={p.today}
                onChange={(e) => p.onDate(e.target.value)}
              />
            </Field>
          </div>
        </section>

        <section aria-label="Activity context" className="block context-panel">
          <h3 className="block__title">
            <Icon name="wp" size={18} /> Activity
          </h3>
          {activity ? (
            <div className="kv-grid kv-grid--three">
              <div>
                <span>Project</span>
                <strong>{projectText(activity.projectRef)}</strong>
              </div>
              <div>
                <span>Job Code</span>
                <strong>{activity.jobCodeRef ?? ''}</strong>
              </div>
              <div>
                <span>WBS</span>
                <strong>{activity.wbsRef ?? ''}</strong>
              </div>
              <div>
                <span>Activity</span>
                <strong>{`${activity.activityRef} ${activity.activityName}`}</strong>
              </div>
              <div>
                <span>FAC CRPO</span>
                <strong>{activity.facCrpo ?? ''}</strong>
              </div>
              <div>
                <span>Discipline</span>
                <strong>{activity.discipline === 'Engineering' ? 'E&I' : (activity.discipline ?? '')}</strong>
              </div>
              <div>
                <span>Baseline</span>
                <strong>
                  {activity.baselineStart || activity.baselineEnd
                    ? `${showDate(activity.baselineStart)} – ${showDate(activity.baselineEnd)}`
                    : ''}
                </strong>
              </div>
              <div>
                <span>Budgeted units</span>
                <strong>{activity.budgetedUnits === undefined ? '' : activity.budgetedUnits.toLocaleString('en-US')}</strong>
              </div>
            </div>
          ) : (
            <div className="kv-grid kv-grid--three">
              <div>
                <span>Activity</span>
                <strong>Choose an activity to see its project, Job Code, WBS, FAC and baseline</strong>
              </div>
            </div>
          )}
        </section>

        <section className="block">
          <h3 className="block__title">
            <Icon name="clock" size={18} /> Estimate by phase (man-hours)
          </h3>
          {phases.map((row, i) => (
            <div key={i} className="phase-line">
              <Field label={`Phase ${i + 1}`}>
                <select
                  className={err(!row.phase).trim()}
                  value={row.phase}
                  onChange={(e) => setPhase(i, { phase: e.target.value })}
                >
                  <option value="" />
                  {PHASE_OPTIONS.filter((o) => o.value === row.phase || !chosen.includes(o.value)).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={`Man hours ${i + 1}`}>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="0"
                  value={row.manhours}
                  onChange={(e) => setPhase(i, { manhours: e.target.value })}
                />
              </Field>
              <Button onClick={() => p.setPhases((rows) => rows.filter((_, n) => n !== i))} aria-label={`Remove phase ${i + 1}`}>
                Remove
              </Button>
            </div>
          ))}
          <div>
            <Button
              onClick={() => p.setPhases((rows) => [...rows, { phase: '', manhours: '' }])}
              disabled={phases.length >= PHASE_OPTIONS.length}
            >
              Add phase
            </Button>
          </div>
        </section>

        <section className="block">
          <h3 className="block__title">
            <Icon name="cube" size={18} /> Materials (one phase per material)
          </h3>
          {materials.map((row, i) => (
            <div key={i} className="phase-line">
              <Field label={`Material ${i + 1}`}>
                <MaterialSelect
                  materials={materialList}
                  value={row.materialRef}
                  onChange={(materialRef) => setMaterial(i, { materialRef })}
                />
              </Field>
              <Field label={`Phase for material ${i + 1}`}>
                <select value={row.phase} onChange={(e) => setMaterial(i, { phase: e.target.value })}>
                  <option value="" />
                  {entered.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Button
                onClick={() => p.setMaterials((rows) => rows.filter((_, n) => n !== i))}
                aria-label={`Remove material ${i + 1}`}
              >
                Remove
              </Button>
            </div>
          ))}
          <div>
            <Button onClick={() => p.setMaterials((rows) => [...rows, { materialRef: '', phase: '' }])}>Add material</Button>
          </div>
        </section>
      </div>
      <ChecksAside checks={p.checks} />
    </div>
  );
}

/** The five live checks of the screen (display only; the field checks and the save step decide, 09 S14). The same for a new request and for a correction. */
export function workPackChecks(f: {
  projectRef: string;
  discipline: string;
  activityRef: string;
  drawingRef: string;
  phases: PhaseRow[];
  materials: MaterialRow[];
  completionDate: string;
  today?: string;
  baseline?: { start?: string | null; end?: string | null };
}): CheckItem[] {
  const check = (ok: boolean) => (ok ? 'pass' : 'fail') as 'pass' | 'fail';
  const phaseRows = f.phases.filter((r) => r.phase !== '' || r.manhours.trim() !== '');
  const hours = phaseRows.map((r) => Number(r.manhours.trim() === '' ? NaN : r.manhours));
  const hoursOk =
    phaseRows.length > 0 &&
    phaseRows.every(
      (r, i) => r.phase !== '' && hours[i] > 0 && hours[i] <= 99999.99 && Math.round(hours[i] * 100) / 100 === hours[i],
    );
  const total = hours.filter((h) => !Number.isNaN(h)).reduce((a, b) => a + b, 0);
  const rows = f.materials.filter((m) => m.materialRef !== '' || m.phase !== '');
  const duplicate = rows.some((m, i) => rows.findIndex((o) => o.materialRef === m.materialRef && o.phase === m.phase) !== i);
  const phaseWithHours = (phase: string) => phaseRows.some((r) => r.phase === phase && r.manhours.trim() !== '');
  const materialsOk =
    rows.length > 0 && !duplicate && rows.every((m) => m.materialRef !== '' && m.phase !== '' && phaseWithHours(m.phase));
  const outside = completionBaselineMessage(f.completionDate, f.baseline);
  const dateOk = f.completionDate !== '' && (!f.today || f.completionDate >= f.today) && !outside;
  return [
    {
      label: 'Assigned project',
      state: check(f.projectRef !== ''),
      detail: f.projectRef ? 'You are assigned to this project' : 'Choose one of your assigned projects',
    },
    {
      label: 'Activity and drawing',
      state: check(f.activityRef !== '' && f.drawingRef !== ''), // an activity has its discipline
      detail:
        f.activityRef && f.drawingRef ? `${f.activityRef} · ${f.drawingRef}` : 'Discipline, activity and drawing are required',
    },
    {
      label: 'Materials',
      state: check(materialsOk),
      detail:
        rows.length === 0
          ? 'At least one material'
          : duplicate
            ? 'Same material twice in one phase'
            : materialsOk
              ? 'OK'
              : 'Each material needs one of the Work Pack’s phases',
    },
    {
      label: 'Man hours',
      state: check(hoursOk),
      detail: hoursOk ? `Total ${total} h` : 'Every phase > 0, at most 2 decimals, up to 99,999.99',
    },
    {
      label: 'Date to complete',
      state: check(dateOk),
      detail: dateOk ? showDate(f.completionDate) : outside ? 'Inside the project baseline' : 'Today or later',
    },
  ];
}

export { phaseLabel };
