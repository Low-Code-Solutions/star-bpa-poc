import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import { appConfig } from '@/config/app.config';
import {
  ActivitySelect,
  DepartmentSelect,
  DrawingSelect,
  MaterialSelect,
  useActivities,
  useBusinessDate,
  useDepartments,
  useDrawings,
  useMaterials,
} from '@/features/reference-data';
import { useMyProjects } from '@/features/projects';
import { completeTask, getTask, listTasks } from '@/features/tasks/services/taskService';
import type { Api } from '@/services/apiClient';
import { USER_TASKS } from '@/utils/constants';
import { showDate } from '@/utils/dates';
import { createdMessage } from '@/utils/handOff';
import { fieldMessages } from '../../fieldMessages';
import { startWorkPack } from '../../services/workpackService';
import { ChecksAside, type CheckItem } from '../ChecksAside';

/**
 * The phases of the estimate block, as the prototype lists them (docs/ui-prototype/10-Persona-PPC-tma.html, Create Work Pack). "E&I" is the prototype's name of the phase the data model calls Engineering
 * (the phase list is Engineering, Cutting, Welding, Finishing; ASSUMPTION, Build Lead, 11 Dec 2026), so the screen shows E&I and sends Engineering.
 */
const PHASES = [
  { label: 'Cutting', value: 'Cutting' },
  { label: 'Welding', value: 'Welding' },
  { label: 'Finishing', value: 'Finishing' },
  { label: 'E&I', value: 'Engineering' },
];
/** The departments the screen offers (the prototype: Fabrication, Erection; ASSUMPTION, Build Lead, 11 Dec 2026). */
const OFFERED_DEPARTMENTS = ['Fabrication', 'Erection'];
const valueOf = (label: string) => PHASES.find((p) => p.label === label)?.value ?? label;
const pause = () => new Promise((resolve) => setTimeout(resolve, appConfig.taskPolling.retryMs));

/**
 * BPA-148 (Ahsan, 11 Dec 2026): the Create Work Pack screen the "Create Work Pack" pill opens (`/workpacks/new`), laid out as the prototype draws it: the Work Pack block (Project, Discipline, Activity, Drawing,
 * Department, Date to complete), the read-only Activity block, two materials with a phase each, the estimate by phase, and the live Checks. "Save as Draft" does what the two steps did before, in one go and through the
 * same backend: it starts the Work Pack request for the chosen project (POST /api/v1/workpacks; the backend's ProjectScope check applies), waits for the Create Work Pack task and completes it with these variables
 * (the same write allow-list, the same save step, the same messages). When the save step sends the task back with messages they show here, and a second "Save as Draft" completes that same task (no second request starts).
 */
export function NewWorkPack({ api }: { api: Api }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const projects = useMyProjects(api);
  const activities = useActivities(api);
  const drawings = useDrawings(api);
  const materials = useMaterials(api);
  const departments = useDepartments(api);
  const today = useBusinessDate(api);

  const [projectRef, setProjectRef] = useState('');
  const [discipline, setDiscipline] = useState('');
  const [activityRef, setActivityRef] = useState('');
  const [drawingRef, setDrawingRef] = useState('');
  const [departmentRef, setDepartmentRef] = useState('Fabrication');
  const [completionDate, setCompletionDate] = useState('');
  const [m1, setM1] = useState('');
  const [p1, setP1] = useState('');
  const [m2, setM2] = useState('');
  const [p2, setP2] = useState('');
  const [lines, setLines] = useState<{ label: string; hours: string }[]>([{ label: '', hours: '' }]); // the estimate lines: a phase and its man hours; "Add phase" adds one
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const started = useRef<{ taskKey: string; processInstanceKey: string } | null>(null); // the request already started, for a second save after the save step's messages

  // A Work Pack is made for an activity, so only a project that has activities is offered (ASSUMPTION; a project with none, such as a planned one, cannot take a Work Pack yet).
  const mine = useMemo(
    () => (projects.data ?? []).filter((p) => activities.some((a) => a.projectRef === p.projectRef)),
    [projects.data, activities],
  );
  useEffect(() => {
    if (!projectRef && mine.length === 1) setProjectRef(mine[0].projectRef);
  }, [mine, projectRef]);

  const ofProject = useMemo(() => activities.filter((a) => a.projectRef === projectRef), [activities, projectRef]);
  const disciplines = useMemo(
    () => [...new Set(ofProject.map((a) => a.discipline).filter((d): d is string => !!d))].sort(),
    [ofProject],
  );
  const offered = ofProject.filter((a) => a.discipline === discipline);
  const activity = activities.find((a) => a.activityRef === activityRef);

  const phaseRows = lines
    .filter((l) => l.label !== '' || l.hours.trim() !== '')
    .map((l) => ({ phase: valueOf(l.label), manhours: l.hours.trim() }));
  const materialRows = [
    ...(m1 || p1 ? [{ materialRef: m1, phase: valueOf(p1) }] : []),
    ...(m2 || p2 ? [{ materialRef: m2, phase: valueOf(p2) }] : []),
  ];
  const form = { activityRef, drawingRef, departmentRef, completionDate, phases: phaseRows, materials: materialRows };
  const entered = PHASES.filter((p) => lines.some((l) => l.label === p.label && l.hours.trim() !== ''));
  const duplicate = !!m1 && m1 === m2 && p1 === p2;
  const problems = [
    ...(projectRef ? [] : ['Choose one of your assigned projects']),
    ...(discipline ? [] : ['Discipline is required']),
    ...fieldMessages(form, today).filter((m) => m !== 'Assign Manhour to each phase'),
    ...(phaseRows.length === 0 ? ['Assign Manhour to each phase'] : []),
    ...(duplicate ? ['The same material cannot be listed twice in one phase'] : []),
  ];
  const hourText = phaseRows.map((r) => Number(r.manhours));
  const hoursOk = phaseRows.length > 0 && hourText.every((h) => h > 0 && h <= 99999.99 && Math.round(h * 100) / 100 === h);
  const total = hourText.filter((h) => !Number.isNaN(h)).reduce((a, b) => a + b, 0);
  const materialsOk =
    !!m1 &&
    !!p1 &&
    (!m2 || !!p2) &&
    !duplicate &&
    entered.some((p) => p.label === p1) &&
    (!m2 || entered.some((p) => p.label === p2));
  const dateOk = completionDate !== '' && (!today || completionDate >= today);
  const check = (ok: boolean) => (ok ? 'pass' : 'fail') as 'pass' | 'fail';
  const checks: CheckItem[] = [
    {
      label: 'Assigned project',
      state: check(projectRef !== ''),
      detail: projectRef ? 'You are assigned to this project' : 'Choose one of your assigned projects',
    },
    {
      label: 'Activity and drawing',
      state: check(discipline !== '' && activityRef !== '' && drawingRef !== ''),
      detail:
        discipline && activityRef && drawingRef
          ? `${activityRef} · ${drawingRef}`
          : 'Discipline, activity and drawing are required',
    },
    {
      label: 'Materials',
      state: check(materialsOk),
      detail: !m1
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
    { label: 'Date to complete', state: check(dateOk), detail: dateOk ? showDate(completionDate) : 'Today or later' },
  ];

  const err = (bad: boolean) => (tried && bad ? ' field--error' : '');

  function setLine(i: number, change: Partial<{ label: string; hours: string }>) {
    setLines((rows) => rows.map((r, n) => (n === i ? { ...r, ...change } : r)));
  }
  function removeLine(i: number) {
    setLines((rows) => rows.filter((_, n) => n !== i));
  }

  function setProject(next: string) {
    setProjectRef(next);
    setDiscipline('');
    setActivityRef('');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (problems.length > 0) {
      setMessages(problems);
      return;
    }
    setBusy(true);
    setMessages([]);
    try {
      if (!started.current) {
        const result = await startWorkPack(api, projectRef);
        if (!('processInstanceKey' in result)) {
          setMessages([result.detail ?? `The Work Pack request could not be started (${result.status})`]);
          return;
        }
        const key = String(result.processInstanceKey);
        // The new Create Work Pack task reaches the task search a moment later (BPA-25: eventually consistent).
        let taskKey: string | undefined;
        for (let attempt = 0; attempt < appConfig.taskPolling.attempts && !taskKey; attempt++) {
          const list = await listTasks(api);
          taskKey = list.find((t) => String(t.processInstanceKey) === key && t.elementId === USER_TASKS.createWorkPack)?.key;
          if (!taskKey) await pause();
        }
        if (!taskKey) {
          setMessages(['The Work Pack request was started; its Create Work Pack task will appear in My tasks shortly']);
          return;
        }
        started.current = { taskKey, processInstanceKey: key };
      }
      const current = started.current;
      const done = await completeTask(api, current.taskKey, {
        activityRef,
        drawingRef,
        departmentRef,
        completionDate,
        phases: phaseRows.map((p) => ({ phase: p.phase, manhours: Number(p.manhours) })),
        materials: materialRows,
      });
      if (!done.ok) {
        setMessages([done.detail ?? `The Work Pack could not be saved (${done.status})`]);
        return;
      }
      // After the completion the save step either saves the Work Pack or sends the task back with its messages (BPMN error, G2): watch for a new task on the same instance.
      let workpackNumber: string | undefined;
      for (let attempt = 0; attempt < appConfig.taskPolling.attempts; attempt++) {
        await pause();
        const open = await listTasks(api);
        const next = open.find(
          (t) => String(t.processInstanceKey) === current.processInstanceKey && t.elementId === USER_TASKS.confirmWorkPack,
        );
        if (next) {
          workpackNumber = (await getTask(api, next.key))?.workpackNumber ?? undefined; // saved: the Confirm Work Pack task carries the new number
          break;
        }
        const back = open.find(
          (t) =>
            String(t.processInstanceKey) === current.processInstanceKey &&
            t.elementId === USER_TASKS.createWorkPack &&
            t.key !== current.taskKey,
        );
        if (back) {
          started.current = { taskKey: back.key, processInstanceKey: current.processInstanceKey };
          const task = await getTask(api, back.key);
          setMessages(
            task?.validationMessages?.length
              ? task.validationMessages
              : ['The Work Pack was not saved; check the fields and try again'],
          );
          return;
        }
      }
      void queryClient.invalidateQueries({ queryKey: ['workpacks'] });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      navigate('/workpacks', { state: { notice: createdMessage(workpackNumber) } });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate aria-label="Create Work Pack" className="task-sheet new-workpack">
      <ErrorMessage messages={tried ? messages : []} />
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> Work Pack
            </h3>
            <div className="fields-grid">
              <Field label="Project">
                <select className={err(!projectRef)} value={projectRef} onChange={(e) => setProject(e.target.value)}>
                  <option value="" />
                  {mine.map((p) => (
                    <option key={p.projectRef} value={p.projectRef}>
                      {p.projectRef}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Discipline">
                <select
                  className={err(!discipline)}
                  value={discipline}
                  onChange={(e) => {
                    setDiscipline(e.target.value);
                    setActivityRef('');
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
                  activities={offered}
                  value={activityRef}
                  onChange={setActivityRef}
                  disabled={!projectRef || !discipline}
                />
                {projectRef && discipline ? null : <small className="field__help">Choose project and discipline first</small>}
              </Field>
              <Field label="Drawing">
                <DrawingSelect drawings={drawings} value={drawingRef} onChange={setDrawingRef} />
              </Field>
              <Field label="Department">
                <DepartmentSelect
                  departments={departments.filter((d) => OFFERED_DEPARTMENTS.includes(d.departmentRef))}
                  value={departmentRef}
                  onChange={setDepartmentRef}
                />
              </Field>
              <Field label="Date to complete">
                <input type="date" value={completionDate} min={today} onChange={(e) => setCompletionDate(e.target.value)} />
              </Field>
            </div>
          </section>
          <section aria-label="Activity context" className="block context-panel">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> Activity · read only from D365 F&amp;O
            </h3>
            {activity ? (
              <dl>
                <dt>Project</dt>
                <dd>{activity.projectRef}</dd>
                <dt>Job Code</dt>
                <dd>{activity.jobCodeRef ?? ''}</dd>
                <dt>WBS</dt>
                <dd>{activity.wbsRef ?? ''}</dd>
                <dt>Activity</dt>
                <dd>{`${activity.activityRef} ${activity.activityName}`}</dd>
                <dt>FAC CRPO</dt>
                <dd>{activity.facCrpo ?? ''}</dd>
                <dt>Discipline</dt>
                <dd>{activity.discipline ?? ''}</dd>
                <dt>Baseline</dt>
                <dd>{`${showDate(activity.baselineStart)} – ${showDate(activity.baselineEnd)}`}</dd>
                <dt>Budgeted units</dt>
                <dd>{activity.budgetedUnits === undefined ? '' : String(activity.budgetedUnits)}</dd>
              </dl>
            ) : (
              <dl>
                <dt>Activity</dt>
                <dd>Choose an activity to see its project, Job Code, WBS, FAC and baseline</dd>
              </dl>
            )}
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="cube" size={18} /> Materials (one phase per material)
            </h3>
            <div className="fields-grid">
              <Field label="Material 1">
                <MaterialSelect materials={materials} value={m1} onChange={setM1} />
              </Field>
              <Field label="Phase for material 1">
                <PhaseSelect phases={entered.map((p) => p.label)} value={p1} onChange={setP1} />
              </Field>
              <Field label="Material 2 (optional)">
                <MaterialSelect materials={materials} value={m2} onChange={setM2} />
              </Field>
              <Field label="Phase for material 2">
                <PhaseSelect phases={entered.map((p) => p.label)} value={p2} onChange={setP2} />
              </Field>
            </div>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="clock" size={18} /> Estimate by phase (man-hours)
            </h3>
            {lines.map((line, i) => (
              <div key={i} className="phase-line">
                <Field label={`Phase ${i + 1}`}>
                  <select value={line.label} onChange={(e) => setLine(i, { label: e.target.value })}>
                    <option value="" />
                    {PHASES.filter((p) => p.label === line.label || !lines.some((l) => l.label === p.label)).map((p) => (
                      <option key={p.label} value={p.label}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={`Man hours ${i + 1}`}>
                  <input
                    type="number"
                    inputMode="decimal"
                    placeholder="0"
                    value={line.hours}
                    onChange={(e) => setLine(i, { hours: e.target.value })}
                  />
                </Field>
                {lines.length > 1 ? (
                  <Button onClick={() => removeLine(i)} aria-label={`Remove phase ${i + 1}`}>
                    Remove
                  </Button>
                ) : null}
              </div>
            ))}
            <Button onClick={() => setLines((l) => [...l, { label: '', hours: '' }])} disabled={lines.length >= PHASES.length}>
              Add phase
            </Button>
          </section>
        </div>
        <ChecksAside checks={checks} />
      </div>
      <div className="task-sheet__actions">
        <Button type="submit" className="button--primary" disabled={busy}>
          Save as Draft
        </Button>
        <Button onClick={() => navigate('/workpacks')}>Cancel</Button>
      </div>
    </form>
  );
}

/** A phase of the Work Pack: only the phases that have man hours entered are offered (D16: a material's phase is one of the Work Pack's phases). */
function PhaseSelect({ phases, value, onChange }: { phases: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" />
      {phases.map((p) => (
        <option key={p} value={p}>
          {p}
        </option>
      ))}
    </select>
  );
}
