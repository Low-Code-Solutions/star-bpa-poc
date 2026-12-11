import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { QueryState } from '@/components/common/StateView';
import { Toast } from '@/components/common/Toast';
import { appConfig } from '@/config/app.config';
import { useAssignmentFileEntries } from '@/features/assignment-files';
import { useStartWorkPack } from '@/features/workpacks/hooks/useStartWorkPack';
import type { Api } from '@/services/apiClient';
import { USER_TASKS } from '@/utils/constants';
import { showDate, showInstantDate } from '@/utils/dates';
import { createdMessage } from '@/utils/handOff';
import { getTask } from '../../services/taskService';
import { useTrailBack } from '@/features/navigation/TrailContext';
import { useTasks } from '../../hooks/useTasks';
import { screenFor } from '../../taskScreens';
import type { TaskSummary } from '../../tasks.types';

/** Pause between task-list reads while waiting for Camunda's search (BPA-25: eventually consistent). Tests shorten it. */
export let RETRY_MS: number = appConfig.taskPolling.retryMs;
export function setRetryMs(ms: number) {
  RETRY_MS = ms;
}

/** The names the prototype gives its tasks (BPA-146); the BPMN names stay in the model. */
const DISPLAY_NAMES: Record<string, string> = {
  [USER_TASKS.confirmWorkPack]: 'Confirm Work Pack',
  [USER_TASKS.signOffRelease]: 'Sign off Work Pack release',
};

const pause = () => new Promise((resolve) => setTimeout(resolve, RETRY_MS));

/**
 * The user's open tasks through the backend task API (S14; BPA-26), and for the Time & Method Analyst the Work Pack request
 * start (BPA-6; D52). A task opens in place on its screen from taskScreens.ts; tasks without a screen stay disabled.
 */
export function TaskList({
  api,
  groups = [],
}: {
  api: Api;
  groups?: string[]; // BPA-146: the Start control moved to the Work Packs page; the groups decide the Production Team's section of Work Packs waiting for an assignment file
}) {
  const query = useTasks(api);
  const files = useAssignmentFileEntries(api, groups); // BPA-146: the Production Team's Work Packs that wait for an assignment file are rows of the table (a hook, so before any return)
  const { refetch } = query;
  const tasks = useMemo(() => query.data ?? [], [query.data]);
  const start = useStartWorkPack(api);
  const [open, setOpen] = useState<TaskSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  // BPA-73: the Work Pack detail's "Open tasks" panel sends the user here with the task to open (navigation state); a task not in the user's list stays unopened.
  const navigate = useNavigate();
  const routeState = useLocation().state as { taskKey?: string; startProject?: string } | null;
  const wanted = routeState?.taskKey;
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const task = wanted && handled.current !== wanted ? tasks.find((t) => t.key === wanted) : undefined;
    if (task) {
      handled.current = wanted ?? null;
      navigate('.', { replace: true, state: null }); // the state is used once: Back, forward or a reload does not open the task again
      setOpen(task);
    }
  }, [wanted, tasks, navigate]);

  const refresh = async () => (await refetch()).data ?? [];

  async function startRequest(projectRef: string) {
    const started = await start(projectRef);
    if (!('processInstanceKey' in started)) {
      setNotice(started.detail ?? `The Work Pack request could not be started (${started.status})`); // BPA-78: a refusal shows the backend's text
      return;
    }
    // The new Create Work Pack task reaches the task search a moment later (BPA-25: eventually consistent).
    for (let attempt = 0; attempt < appConfig.taskPolling.attempts; attempt++) {
      const list = await refresh();
      const created = list.find(
        (t) => t.processInstanceKey === started.processInstanceKey && t.elementId === USER_TASKS.createWorkPack,
      );
      if (created) {
        setOpen(created);
        setNotice(null);
        return;
      }
      await pause();
    }
    setNotice('The Work Pack request was started; its task will appear in the list shortly');
  }

  // BPA-146: the "Create Work Pack" pill of the Work Packs page (BPA-78: a project, then Start) sends the user here with the project; the request starts once and opens its Create task.
  const startProject = routeState?.startProject;
  const startedFor = useRef<string | null>(null);
  useEffect(() => {
    if (startProject && startedFor.current !== startProject) {
      startedFor.current = startProject;
      navigate('.', { replace: true, state: null });
      void startRequest(startProject);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startProject]);

  /**
   * After a completion the save step either saves the Work Pack or sends the task back with its messages (BPMN error, G2).
   * The returned task (a new key on the same instance) reaches the search a moment later, so watch for it and reopen it.
   */
  async function awaitSaveOutcome(done: TaskSummary, message?: string) {
    setOpen(null);
    setNotice('Task completed; checking the save');
    for (let attempt = 0; attempt < appConfig.taskPolling.attempts; attempt++) {
      await pause();
      const list = await refresh();
      const back = list.find(
        (t) => t.processInstanceKey === done.processInstanceKey && t.elementId === done.elementId && t.key !== done.key,
      );
      if (back) {
        setNotice(null);
        setOpen(back);
        return;
      }
      // BPA-148: a created Work Pack is saved once its Confirm Work Pack task exists; that task carries the new number
      const next =
        done.elementId === USER_TASKS.createWorkPack
          ? list.find((t) => t.processInstanceKey === done.processInstanceKey && t.elementId === USER_TASKS.confirmWorkPack)
          : undefined;
      if (next) {
        setNotice(createdMessage((await getTask(api, next.key))?.workpackNumber ?? undefined));
        return;
      }
    }
    // ASSUMPTION: no returned task within ~5 s means the save step accepted the data.
    setNotice(
      (message ?? done.elementId === USER_TASKS.createWorkPack)
        ? createdMessage() // BPA-148: the number is added above when the Confirm Work Pack task has arrived
        : done.elementId === USER_TASKS.bookHours
          ? 'Hours sent to the Timekeeper' // BPA-53 (ASSUMPTION text)
          : done.elementId === USER_TASKS.validateHours ||
              done.elementId === USER_TASKS.approveHoursProduction ||
              done.elementId === USER_TASKS.approveHoursPpc
            ? 'Decision recorded' // BPA-53 (ASSUMPTION text)
            : done.elementId === USER_TASKS.sendHoursToFms
              ? 'Hand-off recorded' // BPA-58 (ASSUMPTION text)
              : done.elementId === USER_TASKS.uploadCompletionReport
                ? 'Completion report sent' // BPA-59 (ASSUMPTION text)
                : done.elementId === USER_TASKS.approveCompletion
                  ? 'Completion % approved' // BPA-60 (ASSUMPTION text)
                  : 'Task completed; the Work Pack is saved',
    );
  }

  const Screen = open ? screenFor(open.elementId) : undefined;
  useTrailBack(open && Screen ? () => setOpen(null) : null); // BPA-126: the breadcrumb item before the open task closes it
  if (open && Screen) {
    return (
      <Screen
        key={open.key}
        api={api}
        taskKey={open.key}
        onDone={(message) => awaitSaveOutcome(open, message)}
        onClose={() => setOpen(null)}
      />
    );
  }

  // BPA-146 (Ahsan, 4 Dec 2026): ONE table like the other lists (the page header already says "My tasks", so no second heading): the open tasks and, for the Production Team, the Work Packs that
  // wait for an assignment file ("Submit Worker assignment"; there is no Camunda task for the file, so they are read from the Work Pack list). An empty list says so in one line inside the table
  // instead of the big "No data for this selection" card (BPA-137's text speaks of filters and date ranges this page does not have). The loading and the error states are BPA-137's.
  // newest first (Ahsan, 8 Dec 2026): the tasks by creation time, the Work Packs that wait for a file by Work Pack number (a later number is a newer Work Pack)
  const newestFirst = [...tasks].sort((a, b) => Date.parse(b.creationDate) - Date.parse(a.creationDate));
  const all: ListRow[] = [
    ...newestFirst.map((t) => {
      const name = DISPLAY_NAMES[t.elementId] ?? t.name;
      const old = Date.now() - Date.parse(t.creationDate) > 2 * 24 * 60 * 60 * 1000;
      return {
        key: t.key,
        cells: [
          name,
          t.workpackNumber ?? '–',
          showInstantDate(t.creationDate),
          old ? (
            <span key="s" className="list-table__warn">
              Waiting more than 48 h
            </span>
          ) : (
            'Open'
          ),
        ],
        action: (
          <button
            type="button"
            className="row-action row-action--icon"
            aria-label={`${name}${t.workpackNumber ? ` ${t.workpackNumber}` : ''}`}
            title="Open"
            disabled={!screenFor(t.elementId)}
            onClick={() => setOpen(t)}
          >
            <Icon name="eye" size={18} strokeWidth={1.8} />
          </button>
        ),
      };
    }),
    ...[...files.entries]
      .sort((a, b) => b.plannedStartDate.localeCompare(a.plannedStartDate) || b.workpackNumber.localeCompare(a.workpackNumber)) // BPA-148 (Ahsan, 12 Dec 2026): the latest planned start first (a Work Pack scheduled just now), not by number: the 76 demo Work Packs have higher numbers and buried a live one on the last page
      .map((f) => ({
        key: `file-${f.workpackNumber}`,
        cells: [
          <span key="n">
            Submit Worker assignment
            <small className="list-table__hint">{`Upload the Worker assignment file for ${f.workpackNumber}; planned start ${showDate(f.plannedStartDate)}`}</small>
          </span>,
          f.workpackNumber,
          showDate(f.plannedStartDate),
          f.overdue ? (
            <span key="s" className="list-table__warn">
              Overdue
            </span>
          ) : (
            'Waiting for file'
          ),
        ],
        action: (
          <button
            type="button"
            className="row-action row-action--icon"
            aria-label={`Submit Worker assignment ${f.workpackNumber}`}
            title="Submit Worker assignment"
            onClick={() => navigate(`/workpacks/${f.workpackNumber}`, { state: { tab: 'Assignment file' } })}
          >
            <Icon name="upload" size={18} strokeWidth={1.8} />
          </button>
        ),
      })),
  ];
  const at = Math.min(page, Math.max(0, Math.ceil(all.length / PAGE_SIZE) - 1));

  return (
    <section aria-label="My tasks" className="tasks">
      <Toast message={notice} onDismiss={() => setNotice(null)} />
      <QueryState query={query} isEmpty={() => false}>
        {() => (
          <>
            <ListTable
              label="My tasks"
              columns={['Task', 'Work Pack', 'Date', 'Status']}
              rows={all.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE)}
              empty="No open tasks. Tasks appear here when a Work Pack needs your action."
            />
            {files.isError ? (
              <p role="alert" className="notice notice--error">
                The Work Packs waiting for an assignment file could not be loaded
              </p>
            ) : null}
            <Pager page={at} total={all.length} onChange={setPage} />
          </>
        )}
      </QueryState>
    </section>
  );
}
