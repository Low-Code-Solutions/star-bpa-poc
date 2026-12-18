import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { ProjectPicker, type ProjectInfo } from '@/components/common/ProjectPicker';
import { QueryState } from '@/components/common/StateView';
import { Toast } from '@/components/common/Toast';
import { appConfig } from '@/config/app.config';
import { useAssignmentFileEntries } from '@/features/assignment-files';
import { useMyProjects } from '@/features/projects';
import { useStartWorkPack } from '@/features/workpacks/hooks/useStartWorkPack';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';
import { USER_TASKS } from '@/utils/constants';
import { createdMessage } from '@/utils/handOff';
import { getTask } from '../../services/taskService';
import { useTrailBack } from '@/features/navigation/TrailContext';
import { useTasks } from '../../hooks/useTasks';
import { screenFor } from '../../taskScreens';
import type { TaskSummary } from '../../tasks.types';
import { fileRow, inDateRange, matchesSearch, taskRow, type TaskRow, type WorkPackFacts } from './taskRows';

export type { TaskRow };

/** The list text of the persona templates when a filter leaves no row (as the Work Packs list). */
const NOTHING_MATCHES = 'Nothing matches your search or filters. Clear filters or widen the date range.';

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

/**
 * BPA-148 (Ahsan, 18 Dec 2026): the PPC Team's My tasks has two tabs. "Approvals" holds the hours approval that reaches PPC at the end of the chain (Supervisor, Timekeeper, Production
 * Supervisor, PPC); "FMS" holds the work PPC does with FMS: send the approved hours, upload the completion report and approve the completion %.
 * ASSUMPTION: Approve completion % belongs to FMS because it follows the FMS completion report; no STAR document says which tab it is on.
 */
type TaskTab = 'approvals' | 'fms';
const TAB_LABELS: Record<TaskTab, string> = { approvals: 'Approvals', fms: 'FMS' };
const FMS_TASKS: string[] = [USER_TASKS.sendHoursToFms, USER_TASKS.uploadCompletionReport, USER_TASKS.approveCompletion];

const pause = () => new Promise((resolve) => setTimeout(resolve, RETRY_MS));

/**
 * The user's open tasks through the backend task API (S14; BPA-26), and for the Time & Method Analyst the Work Pack request
 * start (BPA-6; D52). A task opens in place on its screen from taskScreens.ts; tasks without a screen stay disabled.
 */
export function TaskList({
  api,
  groups = [],
  range = null,
  onRows,
}: {
  api: Api;
  groups?: string[]; // BPA-146: the Start control moved to the Work Packs page; the groups decide the Production Team's section of Work Packs waiting for an assignment file
  range?: { from: string; to: string } | null; // BPA-148: the date range of the page header; null narrows nothing
  onRows?: (rows: TaskRow[]) => void; // BPA-148: the rows the filters leave, for the page's download
}) {
  const query = useTasks(api);
  const files = useAssignmentFileEntries(api, groups); // BPA-146: the Production Team's Work Packs that wait for an assignment file are rows of the table (a hook, so before any return)
  const { refetch } = query;
  const tasks = useMemo(() => query.data ?? [], [query.data]);
  const start = useStartWorkPack(api);
  const [open, setOpen] = useState<TaskSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string[] | null>(null); // BPA-148: null = all projects
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TaskTab>('approvals');
  const tabbed = groups.includes('ppc-team');
  const read = useWorkPackList(api, {});
  const mine = useMyProjects(api); // the picker lists the user's projects even when no open task belongs to one (BPA-148, 16 Dec 2026)
  const workPacks = useMemo(() => (Array.isArray(read.data) ? read.data : []), [read.data]);
  const facts = useMemo(() => new Map<string, WorkPackFacts>(workPacks.map((r) => [r.workpackNumber, r])), [workPacks]);
  const info = useMemo(() => {
    const m: Record<string, ProjectInfo> = {};
    for (const r of workPacks) if (r.projectName) m[r.projectRef] = { name: r.projectName };
    return m;
  }, [workPacks]);
  // BPA-148 (Ahsan, 16 Dec 2026): every row carries what the filters, the search and the download need: its Work Pack's project and D365 references, its date and how long it has waited
  const rows = useMemo(() => {
    const now = Date.now();
    const newest = [...tasks].sort((x, y) => Date.parse(y.creationDate) - Date.parse(x.creationDate)); // newest first (Ahsan, 8 Dec 2026)
    const waiting = [...files.entries].sort(
      (x, y) => y.plannedStartDate.localeCompare(x.plannedStartDate) || y.workpackNumber.localeCompare(x.workpackNumber),
    ); // BPA-148 (Ahsan, 12 Dec 2026): the latest planned start first, not by number
    return [
      ...newest.map((t) =>
        taskRow(t, DISPLAY_NAMES[t.elementId] ?? t.name, t.workpackNumber ? facts.get(t.workpackNumber) : undefined, now),
      ),
      ...waiting.map((f) => fileRow(f, facts.get(f.workpackNumber))),
    ];
  }, [tasks, files.entries, facts]);
  const options = useMemo(
    () =>
      [
        ...new Set([
          ...(Array.isArray(mine.data) ? mine.data : []).map((p) => p.projectRef),
          ...rows.map((r) => r.project).filter(Boolean),
        ]),
      ].sort(),
    [mine.data, rows],
  );
  const q = search.trim().toLowerCase();
  const tabOf = useMemo(() => {
    const byKey = new Map(tasks.map((t) => [t.key, t.elementId]));
    return (r: TaskRow): TaskTab => (FMS_TASKS.includes(byKey.get(r.key) ?? '') ? 'fms' : 'approvals');
  }, [tasks]);
  const matching = useMemo(
    () => rows.filter((r) => (picked === null || picked.includes(r.project)) && inDateRange(r, range) && matchesSearch(r, q)),
    [rows, picked, range, q],
  );
  const counts = useMemo(
    () => ({
      approvals: matching.filter((r) => tabOf(r) === 'approvals').length,
      fms: matching.filter((r) => tabOf(r) === 'fms').length,
    }),
    [matching, tabOf],
  );
  const shown = useMemo(() => (tabbed ? matching.filter((r) => tabOf(r) === tab) : matching), [matching, tabbed, tab, tabOf]);
  const sent = useRef('');
  useEffect(() => {
    const signature = shown.map((r) => r.key).join('|');
    if (onRows && sent.current !== signature) {
      sent.current = signature;
      onRows(shown);
    }
  }, [shown, onRows]);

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
  // instead of the big "No data for this selection" card. The loading and the error states are BPA-137's.
  // BPA-148 (Ahsan, 16 Dec 2026): as docs/ui-prototype draws My tasks: the Projects picker, a search, and the columns Task, Reference, Details and Waiting (hours since the task was created).
  const taskByKey = new Map(tasks.map((t) => [t.key, t]));
  const all: ListRow[] = shown.map((r) => {
    const t = r.kind === 'task' ? taskByKey.get(r.key) : undefined;
    const waiting =
      r.level === 'none' ? (
        r.waiting
      ) : (
        <span
          key="s"
          className={`list-table__wait list-table__wait--${r.level}${r.late ? ' list-table__warn' : ''}`}
          title={
            r.kind === 'task'
              ? { ok: 'Waiting up to 24 h', soon: 'Waiting 24 to 48 h', late: 'Waiting more than 48 h' }[r.level]
              : undefined
          }
        >
          {r.waiting}
        </span>
      );
    const name =
      r.kind === 'file' ? (
        <span key="n">
          {r.name}
          <small className="list-table__hint">{r.hint}</small>
        </span>
      ) : (
        r.name
      );
    return {
      key: r.key,
      cells: [name, r.reference, r.details, waiting],
      action:
        r.kind === 'task' && t ? (
          <button
            type="button"
            className="row-action row-action--icon"
            aria-label={`${r.name}${t.workpackNumber ? ` ${t.workpackNumber}` : ''}`}
            title="Open"
            disabled={!screenFor(t.elementId)}
            onClick={() => setOpen(t)}
          >
            <Icon name="eye" size={18} strokeWidth={1.8} />
          </button>
        ) : (
          <button
            type="button"
            className="row-action row-action--icon"
            aria-label={`Submit Worker assignment ${r.reference}`}
            title="Submit Worker assignment"
            onClick={() => navigate(`/tasks/assignment/${r.reference}`)}
          >
            <Icon name="upload" size={18} strokeWidth={1.8} />
          </button>
        ),
    };
  });
  const at = Math.min(page, Math.max(0, Math.ceil(all.length / PAGE_SIZE) - 1));

  return (
    <section aria-label="My tasks" className="tasks">
      <Toast message={notice} onDismiss={() => setNotice(null)} />
      <QueryState query={query} isEmpty={() => false}>
        {() => (
          <>
            <div className="list-picker">
              <ProjectPicker
                options={options}
                info={info}
                selected={picked ?? options}
                onChange={(next) => {
                  setPicked(next.length === options.length ? null : next);
                  setPage(0);
                }}
              />
            </div>
            <div className="list-tools">
              <input
                type="search"
                className="list-tools__search"
                aria-label="Search tasks"
                placeholder="Search tasks"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
              />
            </div>
            {tabbed ? (
              <div role="tablist" aria-label="My tasks sections" className="tabs tasks__tabs">
                {(['approvals', 'fms'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => {
                      setTab(t);
                      setPage(0);
                    }}
                  >
                    {TAB_LABELS[t]} <span className="tasks__tab-count">{counts[t]}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <ListTable
              label="My tasks"
              columns={['Task', 'Reference', 'Details', 'Waiting']}
              rows={all.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE)}
              empty={
                rows.length === 0
                  ? 'No open tasks. Tasks appear here when a Work Pack needs your action.'
                  : matching.length > 0
                    ? tab === 'fms'
                      ? 'No FMS tasks. They appear here when hours are ready to send to FMS or a completion report is due.'
                      : 'No approvals waiting. Hours approvals appear here when the Production Supervisor has approved them.'
                    : NOTHING_MATCHES
              }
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
