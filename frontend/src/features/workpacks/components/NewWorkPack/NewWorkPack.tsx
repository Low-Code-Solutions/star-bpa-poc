import { useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { appConfig } from '@/config/app.config';
import { useActivities, useBusinessDate } from '@/features/reference-data';
import { completeTask, getTask, listTasks } from '@/features/tasks/services/taskService';
import type { Api } from '@/services/apiClient';
import { USER_TASKS } from '@/utils/constants';
import { createdMessage } from '@/utils/handOff';
import { fieldMessages } from '../../fieldMessages';
import { baselineOf } from '../../hooks/useWorkPackForm';
import { startWorkPack } from '../../services/workpackService';
import type { MaterialRow, PhaseRow } from '../../workpacks.types';
import { WorkPackForm, workPackChecks } from '../WorkPackForm';

const pause = () => new Promise((resolve) => setTimeout(resolve, appConfig.taskPolling.retryMs));

/**
 * BPA-148 (Ahsan, 11 Dec 2026; layout 16 Dec 2026): the Create Work Pack screen the "Create Work Pack" pill opens (`/workpacks/new`), laid out by the shared WorkPackForm (the same layout the task shows when it comes back
 * for a correction): the Work Pack block, the read-only Activity block, the estimate by phase, the materials and the live Checks. "Save as Draft" starts the Work Pack request for the chosen project
 * (POST /api/v1/workpacks; the backend's ProjectScope check applies), waits for the Create Work Pack task and completes it with these variables (the same write allow-list, the same save step, the same messages).
 * When the save step sends the task back with messages they show here, and a second "Save as Draft" completes that same task (no second request starts).
 */
export function NewWorkPack({ api }: { api: Api }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const today = useBusinessDate(api);
  const activityList = useActivities(api);

  const [projectRef, setProjectRef] = useState('');
  const [discipline, setDiscipline] = useState('');
  const [activityRef, setActivityRef] = useState('');
  const [drawingRef, setDrawingRef] = useState('');
  const [departmentRef, setDepartmentRef] = useState('Fabrication');
  const [completionDate, setCompletionDate] = useState('');
  const [phases, setPhases] = useState<PhaseRow[]>([{ phase: '', manhours: '' }]); // the estimate lines: a phase (once each) and its man hours
  const [materials, setMaterials] = useState<MaterialRow[]>([{ materialRef: '', phase: '' }]); // the material lines: a material and one of the chosen phases
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const started = useRef<{ taskKey: string; processInstanceKey: string } | null>(null); // the request already started, for a second save after the save step's messages

  const phaseRows = phases
    .filter((l) => l.phase !== '' || l.manhours.trim() !== '')
    .map((l) => ({ phase: l.phase, manhours: l.manhours.trim() }));
  const materialRows = materials
    .filter((m) => m.materialRef !== '' || m.phase !== '')
    .map((m) => ({ materialRef: m.materialRef, phase: m.phase }));
  const form = { activityRef, drawingRef, departmentRef, completionDate, phases: phaseRows, materials: materialRows };
  const duplicate = materialRows.some(
    (m, i) => materialRows.findIndex((o) => o.materialRef === m.materialRef && o.phase === m.phase) !== i,
  );
  const problems = [
    ...(projectRef ? [] : ['Choose one of your assigned projects']),
    ...fieldMessages(form, today, baselineOf(activityList, activityRef)).filter((m) => m !== 'Assign Manhour to each phase'),
    ...(phaseRows.length === 0 ? ['Assign Manhour to each phase'] : []),
    ...(duplicate ? ['The same material cannot be listed twice in one phase'] : []),
  ];
  const checks = workPackChecks({
    projectRef,
    discipline,
    activityRef,
    drawingRef,
    phases,
    materials,
    completionDate,
    today,
    baseline: baselineOf(activityList, activityRef),
  });

  function setProject(next: string) {
    setProjectRef(next);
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
      <WorkPackForm
        api={api}
        projectRef={projectRef}
        onProject={setProject}
        discipline={discipline}
        onDiscipline={setDiscipline}
        activityRef={activityRef}
        onActivity={setActivityRef}
        drawingRef={drawingRef}
        onDrawing={setDrawingRef}
        departmentRef={departmentRef}
        onDepartment={setDepartmentRef}
        completionDate={completionDate}
        onDate={setCompletionDate}
        today={today}
        phases={phases}
        setPhases={setPhases}
        materials={materials}
        setMaterials={setMaterials}
        tried={tried}
        checks={checks}
      />
      <div className="task-sheet__actions">
        <Button type="submit" className="button--primary" disabled={busy}>
          Save as Draft
        </Button>
        <Button onClick={() => navigate('/workpacks')}>Cancel</Button>
      </div>
    </form>
  );
}
