import { useState } from 'react';
import { useNavigate } from 'react-router';
import { DonutCard, type DonutRow } from '@/components/common/DonutCard';
import { ButterflyList, PhaseBars, StackedShareBars, type PhaseBar } from '@/components/common/BarList';
import { KpiTile } from '@/components/common/KpiTile';
import { SectionFilter, type FilterGroupDef } from '@/components/common/SectionFilter';
import { SectionPanel } from '@/components/common/SectionPanel';
import { Icon } from '@/components/common/Icon';
import { EmptyState, QueryStatus } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { canOpenModule, isLeadership } from '@/features/navigation/navigation';
import { useMyProjects } from '@/features/projects';
import { useTasks } from '@/features/tasks/hooks/useTasks';
import { workPackDetails } from '@/features/tasks/components/TaskList/taskRows';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';
import type { TaskSummary, WorkPackListRow } from '@/types/api';
import { showDate, showInstantDate } from '@/utils/dates';
import { PERSONAS } from '@/utils/personas';
import type { DashboardManHours } from '../dashboard.types';
import { PALETTE, SERIES } from '@/styles/palette';

type PhaseRow = NonNullable<DashboardManHours['phases']>[number];
import { useDashboardFilters } from '../DashboardFilters';
import {
  useDashboardManHours,
  useDashboardManHoursAt,
  useDashboardManpower,
  useDashboardWork,
  useNotifications,
} from '../hooks/useDashboardReads';
import { SUMMARY_SENTENCE, personaGroup } from '../sections';
import { useSectionFilter } from '../sectionFilters';
import { STATUS_COLORS } from '../statusColors';
import { TasksPendingTable } from './TasksPendingTable';
import { WaitingCards } from './WaitingCards';

const HOUR = 3_600_000;
const num = new Intl.NumberFormat('en-US');
const hours = (n: number) => `${num.format(Math.round(n))} h`;
const waitOf = (t: TaskSummary) => Math.max(0, Math.floor((Date.now() - Date.parse(t.creationDate)) / HOUR));
/** The Work Pack status a Tasks pending row counts (BPA-129; ASSUMPTION: a label to status map until the real read carries a target). */
const PENDING_STATUS: Record<string, string> = {
  'Draft Work Packs': 'Draft',
  'Released, not scheduled': 'Released',
  'Work Packs in progress': 'In Progress',
  'Waiting for Workers': 'Released',
};
const DONUT_COLORS = SERIES.slice(0, 4);

/** BPA-122 (ASSUMPTION, no source names it): what Summary says to the leadership persona, who reads the dashboard only; the Leadership Dashboard is BPA-118. */
const NO_TASKS_FOR_LEADERSHIP = 'No tasks for your role: Leadership reads the dashboard only.';

type Props = { api: Api };

/** The Work Packs and tasks in the selected projects (the user's own scope; the backend limits both, BPA-79). */
function useScoped(api: Api, enabled = true) {
  const { projects } = useDashboardFilters();
  const list = useWorkPackList(api, {}, enabled);
  const tasks = useTasks(api, enabled);
  const rows: WorkPackListRow[] = (list.data ?? []).filter((r) => projects.includes(r.projectRef));
  const known = new Map((list.data ?? []).map((r) => [r.workpackNumber, r.projectRef]));
  const myTasks = (tasks.data ?? []).filter(
    (t) => !t.workpackNumber || !known.has(t.workpackNumber) || projects.includes(known.get(t.workpackNumber) ?? ''),
  );
  return { list, tasks, rows, myTasks };
}

/** 1 Summary: the persona sentence and four tiles (BPA-127; U-D84). All four come from the backend. */
export function SummarySection({ api }: Props) {
  const navigate = useNavigate();
  const { me } = useAuth();
  const group = personaGroup(me?.groups ?? []);
  const leadership = isLeadership(me?.groups ?? []); // BPA-122: the backend refuses its task, Work Pack and notification reads (dashboard only)
  const { tasks, myTasks } = useScoped(api, !leadership);
  const projects = useMyProjects(api);
  const notifications = useNotifications(api, !leadership);
  const waiting = myTasks.length ? Math.max(...myTasks.map(waitOf)) : 0;
  const over = myTasks.filter((t) => waitOf(t) > 48).length;
  return (
    <SectionPanel id="h-sum" title="Summary" icon="tasks">
      {group ? <p className="section-panel__sub">{SUMMARY_SENTENCE[group]}</p> : null}
      {leadership ? <p className="section-panel__sub">{NO_TASKS_FOR_LEADERSHIP}</p> : <QueryStatus query={tasks} cards={1} />}
      <div className="kpi-grid">
        {leadership ? null : (
          <KpiTile
            label="My open tasks"
            value={tasks.data ? String(myTasks.length) : '…'}
            sub={myTasks.length ? `Oldest waiting ${waiting} h` : 'All done'}
            onOpen={() => navigate('/tasks')}
          />
        )}
        {leadership ? null : (
          <KpiTile
            label="Waiting over 48 h"
            value={tasks.data ? String(over) : '…'}
            sub={over ? 'Over 48 h' : 'None overdue'}
            tone={over ? 'bad' : 'good'}
            onOpen={() => navigate('/tasks')}
          />
        )}
        <KpiTile
          label="My projects"
          value={projects.data ? String(projects.data.length) : '…'}
          sub="Assigned by the PPC Team"
          onOpen={() => navigate('/projects')}
        />
        {leadership ? null : (
          <KpiTile
            label="Notifications"
            value={notifications.data ? String(notifications.data.length) : '…'}
            sub="Latest first"
          />
        )}
      </div>
    </SectionPanel>
  );
}

/** 2 Needs attention: the user's oldest tasks as cards (a card opens the task on My tasks), and the notifications. */
export function NeedsAttentionSection({ api }: Props) {
  const navigate = useNavigate();
  const { me } = useAuth();
  const group = personaGroup(me?.groups ?? []);
  const leadership = isLeadership(me?.groups ?? []);
  const { tasks, myTasks } = useScoped(api, !leadership);
  const notifications = useNotifications(api, !leadership);
  const packs = useWorkPackList(api, {}, !leadership);
  const facts = new Map((Array.isArray(packs.data) ? packs.data : []).map((w) => [w.workpackNumber, w]));
  const top = [...myTasks].sort((a, b) => Date.parse(a.creationDate) - Date.parse(b.creationDate)).slice(0, 4);
  const empty =
    group === 'cost-controller'
      ? 'No workflow tasks for the Cost Controller in Epic 2; review the CBS alerts.'
      : 'No open tasks. Well done.';
  return (
    <SectionPanel
      id="h-att"
      title="Needs attention"
      icon="alert"
      count={leadership || !tasks.data ? undefined : myTasks.length}
      note={
        leadership || !group || !SUMMARY_SENTENCE[group] ? undefined : (
          <>
            <strong>Business value:</strong> {SUMMARY_SENTENCE[group]}
          </>
        )
      }
      actions={
        leadership ? undefined : (
          <button type="button" className="section-link" onClick={() => navigate('/tasks')}>
            View all
          </button>
        )
      }
    >
      {leadership ? <p className="section-panel__sub">No tasks for your role.</p> : <QueryStatus query={tasks} cards={1} />}
      {tasks.data && top.length === 0 ? <p className="section-panel__sub">{empty}</p> : null}
      <div className="task-cards">
        {top.map((t) => {
          const wait = waitOf(t);
          const title = `${t.name}${t.workpackNumber ? ` ${t.workpackNumber}` : ''}`;
          const late = wait > 48;
          // BPA-148 (Ahsan, 17 Dec 2026), as docs/ui-prototype draws the card: clock icon, task name, High (over 48 h) or Waiting pill, department pill, then "Waiting n h · Work Pack · project · ..."
          const reference = t.workpackNumber ?? (t.weekEnding ? `Week ending ${showDate(t.weekEnding)}` : '');
          const detail = t.workpackNumber ? workPackDetails(facts.get(t.workpackNumber), '') : '';
          return (
            <button
              key={t.key}
              type="button"
              className="task-card task-card--attn"
              aria-label={title}
              onClick={() => navigate('/tasks', { state: { taskKey: t.key } })}
            >
              <Icon name="clock" size={20} strokeWidth={1.8} />
              <span className="task-card__body">
                <span className="task-card__title">
                  <strong>{t.name}</strong>
                  <span className={late ? 'pill pill--bad' : 'pill pill--wait'}>{late ? 'High' : 'Waiting'}</span>
                  {me && PERSONAS[group ?? '']?.department ? (
                    <span className="pill pill--dept">{PERSONAS[group ?? ''].department}</span>
                  ) : null}
                </span>
                <span className="task-card__meta">
                  <Icon name="clock" size={15} strokeWidth={1.8} />
                  {[`Waiting ${wait} h`, reference, detail].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {notifications.data && notifications.data.length > 0 ? (
        <div className="notice-list">
          <h3>Notifications</h3>
          {notifications.data.slice(0, 4).map((n) => (
            <div key={`${n.kind}-${n.workpackNumber}-${n.sentAt}`} className="notice-list__row">
              <span>{n.message ?? `Drawing ${n.drawingRef ?? ''} revised for ${n.workpackNumber}`}</span>
              <span>{showInstantDate(n.sentAt)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </SectionPanel>
  );
}

/** 3 Where is work waiting?: the three Work Pack statuses with the role cards of the selected one. Fed from the `work` read (WireMock until step 2). */
export function WaitingSection() {
  const navigate = useNavigate();
  const { me } = useAuth();
  const groups = me?.groups ?? [];
  const persona = personaGroup(groups) ?? '';
  const work = useDashboardWork(persona);
  const own = work.data?.statuses.find((s) => s.roles.some((r) => r.group === persona))?.status ?? 'Draft';
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? own;
  return (
    <SectionPanel
      id="h-ww"
      title="Where is work waiting?"
      subtitle="Pick a Work Pack status to see which role holds the work now."
      icon="tasks"
    >
      <QueryStatus query={work} />
      {work.data ? (
        <WaitingCards
          statuses={work.data.statuses}
          selected={selected}
          persona={persona}
          onSelect={setPicked}
          onOpen={(r, status) =>
            r.group === persona
              ? navigate('/tasks')
              : canOpenModule(groups, 'wps')
                ? navigate('/workpacks', { state: { status } })
                : canOpenModule(groups, 'sheets')
                  ? navigate('/timesheets')
                  : navigate('/tasks')
          }
        />
      ) : null}
    </SectionPanel>
  );
}

/** 4 Progress to date: Completed and Average completion from the Work Pack list (backend); Gained last week and Earned vs Estimated from the `work` read (WireMock until step 2). */
export function ProgressSection({ api }: Props) {
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const { list, rows } = useScoped(api);
  const work = useDashboardWork(persona);
  const done = rows.filter((r) => r.status === 'Completed').length;
  const inProgress = rows.filter((r) => r.status === 'In Progress');
  // a Work Pack with no locked week has no completion yet, so it is not counted as 0 %
  const locked = inProgress.filter((r) => r.approvedPct !== null && r.approvedPct !== undefined);
  const average = locked.length ? Math.round(locked.reduce((s, r) => s + (r.approvedPct ?? 0), 0) / locked.length) : null;
  const progress = work.data?.progress;
  const earned = progress?.earnedHours;
  const estimated = progress?.estimatedHours;
  const unavailable = work.isError ? 'Could not be loaded' : undefined;
  return (
    <SectionPanel
      id="h-pg"
      title="Progress to date"
      subtitle={`Completion of your ${rows.length} Work Packs in the selected projects.`}
      icon="chart"
    >
      <QueryStatus query={list} cards={1} />
      <div className="kpi-grid">
        <KpiTile
          label="Completed Work Packs"
          dot="#2e9a5e"
          value={`${done} of ${rows.length}`}
          sub={rows.length ? `${Math.round((done / rows.length) * 100)}% complete` : '–'}
        />
        <KpiTile
          label="Average completion"
          dot={PALETTE.primary}
          value={average === null ? '–' : `${average}%`}
          sub={`${inProgress.length} Work Packs In Progress`}
        />
        <KpiTile
          label="Gained last week"
          dot="#8e6cc9"
          value={progress?.gainedLastWeekPoints !== undefined ? `+${progress.gainedLastWeekPoints} pts` : '–'}
          sub={
            unavailable ??
            (progress?.lastWeekEnding ? `Average per Work Pack · week ending ${showDate(progress.lastWeekEnding)}` : undefined)
          }
        />
        <KpiTile
          label="Earned vs Estimated"
          dot="#b88a00"
          value={earned !== undefined && estimated ? `${Math.round((earned / estimated) * 100)}%` : '–'}
          sub={
            unavailable ??
            (earned !== undefined && estimated !== undefined ? `${hours(earned)} of ${hours(estimated)}` : undefined)
          }
        />
      </div>
    </SectionPanel>
  );
}

/** 5 Projects & Work Packs: one stacked share bar per project, from the Work Pack list (backend). A bar opens Work Packs filtered to the project. */
export function ProjectsSection({ api }: Props) {
  const navigate = useNavigate();
  const { list, rows: allRows } = useScoped(api);
  const statuses = ['Draft', 'Released', 'In Progress', 'Completed'];
  // BPA-130: the section filter, Work Pack status (the counts come from the Work Pack list). Discipline is not offered: the list row has no discipline.
  const filter = useSectionFilter('projects');
  const chosen = filter.selected.status ?? [];
  const rows = chosen.length ? allRows.filter((r) => chosen.includes(r.status)) : allRows;
  const projects = [...new Set(rows.map((r) => r.projectRef))].sort();
  const bars = projects.map((p) => {
    const mine = rows.filter((r) => r.projectRef === p);
    return {
      name: p,
      total: mine.length,
      segments: statuses.map((s) => ({ label: s, count: mine.filter((r) => r.status === s).length, color: STATUS_COLORS[s] })),
    };
  });
  const groups: FilterGroupDef[] = [
    {
      key: 'status',
      label: 'Work Pack status',
      values: statuses.map((s) => ({ value: s, count: String(allRows.filter((r) => r.status === s).length) })),
    },
  ];
  return (
    <SectionPanel
      id="h-pw"
      title="Projects & Work Packs"
      icon="folder"
      actions={
        list.data ? (
          <SectionFilter
            groups={groups}
            selected={filter.selected}
            onToggle={filter.toggle}
            onSelectAll={filter.selectAll}
            onClear={filter.clear}
          />
        ) : undefined
      }
    >
      <QueryStatus query={list} cards={1} />
      <div className="legend">
        {statuses.map((s) => (
          <span key={s}>
            <i style={{ background: STATUS_COLORS[s] }} aria-hidden="true" />
            {s}
          </span>
        ))}
      </div>
      {list.data && rows.length === 0 && filter.count > 0 ? (
        <EmptyState action={{ label: 'Clear all filters', onClick: filter.clear }} />
      ) : list.data ? (
        <div className="bar-card">
          <div className="bar-card__title">Work Pack status by project</div>
          <StackedShareBars rows={bars} onOpen={(project) => navigate('/workpacks', { state: { project } })} />
        </div>
      ) : null}
    </SectionPanel>
  );
}

/** 6 Tasks pending: the donut and the rows of the persona's department, from the `work` read (WireMock until step 2). */
export function TasksPendingSection({ headless = false }: { headless?: boolean }) {
  const navigate = useNavigate();
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const work = useDashboardWork(persona);
  const department = PERSONAS[persona]?.department ?? '';
  // Where a row opens (BPA-129; ASSUMPTION, the template opens My tasks for every row): a row that counts Work Packs by status opens Work Packs filtered to that status, a row that counts
  // time sheets opens Time sheets for the roles that have it, the others My tasks. The rows are WireMock labels, so this keys on the label until the real read carries a target.
  const groups = me?.groups ?? [];
  const openPending = (type: string) => {
    const status = PENDING_STATUS[type];
    if (status && canOpenModule(groups, 'wps')) {
      navigate('/workpacks', { state: { status } });
    } else if (type.startsWith('Hours with ') && canOpenModule(groups, 'sheets')) {
      navigate('/timesheets');
    } else {
      navigate('/tasks');
    }
  };
  const rows: DonutRow[] = (work.data?.tasksPending ?? []).map((r, i) => ({
    label: r.type,
    value: r.unit === 'hours' ? hours(r.value) : String(r.value),
    share: r.unit === 'count' ? r.value : 0,
    color: DONUT_COLORS[i % DONUT_COLORS.length],
    onOpen: () => openPending(r.type),
  }));
  const total = (work.data?.tasksPending ?? []).filter((r) => r.unit === 'count').reduce((s, r) => s + r.value, 0);
  return (
    <SectionPanel
      id="h-dp"
      title="Tasks pending"
      subtitle={`Open work in ${department}, by type.`}
      icon="tasks"
      headless={headless}
    >
      <QueryStatus query={work} />
      {work.data ? <DonutCard total={total} unit="tasks" alt={`${total} tasks pending in ${department}`} rows={rows} /> : null}
      {work.data ? <TasksPendingTable rows={work.data.taskRows ?? []} /> : null}
    </SectionPanel>
  );
}

/** The Phase filter shared by the two Man-hours sections (the templates' `mh` and `ph` both use it): the phases of the demo `man-hours` read with their estimated hours. */
function usePhaseFilter(phases: PhaseRow[]) {
  const filter = useSectionFilter('manHours');
  const groups: FilterGroupDef[] = [
    { key: 'phase', label: 'Phase', values: phases.map((p) => ({ value: p.phase, count: hours(p.estimatedHours) })) },
  ];
  const chosen = filter.selected.phase ?? [];
  const shown = chosen.length ? phases.filter((p) => chosen.includes(p.phase)) : phases;
  const pill = (
    <SectionFilter
      groups={groups}
      selected={filter.selected}
      onToggle={filter.toggle}
      onSelectAll={filter.selectAll}
      onClear={filter.clear}
    />
  );
  return { filter, shown, filtered: chosen.length > 0, pill };
}

/** 7 Man-hours and progress: Estimated, Plan (P6), Earned (locked), Actual (approved), from the `man-hours` read (WireMock until step 2). Plan has no source: "No plan data". With a Phase filter the tiles sum the chosen phases. */
export function ManHoursSection() {
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const read = useDashboardManHours(persona);
  const d = read.data;
  const { filter, shown, filtered, pill } = usePhaseFilter(d?.phases ?? []);
  const sum = (pick: (p: PhaseRow) => number | undefined) => shown.reduce((s, p) => s + (pick(p) ?? 0), 0);
  const estimated = filtered ? sum((p) => p.estimatedHours) : (d?.estimatedHours ?? 0);
  // no source splits the earned hours by phase (BPA-140): under a Phase filter Earned is not shown, like On leave on Manpower (BPA-130)
  const earned = filtered ? undefined : d?.earnedHours;
  const actual = filtered ? sum((p) => p.actualHours) : d?.actualHours;
  const ratio = earned ? Math.round(((actual ?? 0) / earned) * 100) : null;
  return (
    <SectionPanel
      id="h-mh"
      title="Man-hours and progress"
      subtitle={`Hours on your ${d?.workpacks ?? 0} Work Packs: estimated, planned, earned and approved actual.`}
      icon="clock"
      actions={d ? pill : undefined}
    >
      <QueryStatus query={read} cards={1} />
      {d && !(filter.count > 0 && shown.length === 0) ? (
        <div className="kpi-grid">
          <KpiTile label="Estimated" dot="#d0d5dd" value={hours(estimated)} sub={`${d.workpacks} Work Packs`} />
          <KpiTile
            label="Plan (P6)"
            dot={PALETTE.blueMid}
            value={d.planHours !== undefined && !filtered ? hours(d.planHours) : 'No plan data'}
            sub={d.planHours !== undefined && !filtered ? 'Planned to date' : undefined}
          />
          <KpiTile
            label="Earned (locked)"
            dot={PALETTE.primary}
            value={earned !== undefined ? hours(earned) : '–'}
            sub={
              filtered
                ? 'Not split by phase'
                : earned !== undefined && estimated
                  ? `${Math.round((earned / estimated) * 100)}% of estimated`
                  : undefined
            }
          />
          <KpiTile
            label="Actual (approved)"
            dot={PALETTE.text}
            value={actual !== undefined ? hours(actual) : '–'}
            sub={ratio !== null ? `${ratio}% of earned` : undefined}
            tone={ratio !== null && ratio > 105 ? 'bad' : 'good'}
          />
        </div>
      ) : null}
      {d && filter.count > 0 && shown.length === 0 ? (
        <EmptyState action={{ label: 'Clear all filters', onClick: filter.clear }} />
      ) : null}
    </SectionPanel>
  );
}

/**
 * 8 Man-hours by phase: Estimated, Earned (locked) and Actual (approved) per phase, from the `man-hours` read. BPA-148 (Ahsan, 17 Dec 2026): like the Leadership page, the figures are read AT the last Locked week
 * (from the start to that week), so the actual hours are the approved hours to date and not those of an open week that has none yet; with no Locked week the selected dates are read and no Earned is shown.
 * The same Phase filter as section 7.
 */
export function PhaseSection() {
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const read = useDashboardManHours(persona);
  const work = useDashboardWork(persona);
  const lastWeekEnding = work.data?.progress?.lastWeekEnding;
  const at = useDashboardManHoursAt(lastWeekEnding);
  const ready = Boolean(read.data && (lastWeekEnding === undefined || at.data));
  const basis = at.data?.phases ?? read.data?.phases ?? [];
  const { filter, shown, pill } = usePhaseFilter(basis);
  const rows: PhaseBar[] = shown.map((p) => {
    const actual = p.actualHours ?? 0;
    return {
      label: p.phase,
      estimated: p.estimatedHours,
      actual,
      estimatedText: hours(p.estimatedHours),
      actualText: hours(actual),
      earned: p.earnedHours,
      earnedText: p.earnedHours !== undefined ? hours(p.earnedHours) : undefined,
    };
  });
  return (
    <SectionPanel
      id="h-ph"
      title="Man-hours by phase"
      subtitle="Which phase is behind or using more hours than earned."
      icon="chart"
      actions={ready ? pill : undefined}
    >
      <QueryStatus query={read} cards={1} />
      {ready && filter.count > 0 && shown.length === 0 ? (
        <EmptyState action={{ label: 'Clear all filters', onClick: filter.clear }} />
      ) : ready ? (
        <PhaseBars rows={rows} />
      ) : null}
    </SectionPanel>
  );
}

/** 9 Manpower: four tiles and the butterfly list by Position (Direct Hire left, Rental right), from the `manpower` read (WireMock until step 2). Filters: Position and Employee Type. */
export function ManpowerSection({ headless = false }: { headless?: boolean }) {
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const read = useDashboardManpower(persona);
  const d = read.data;
  const filter = useSectionFilter('manpower');
  const positions = d?.positions ?? [];
  const chosenPositions = filter.selected.position ?? [];
  const chosenTypes = filter.selected.type ?? [];
  const wantsDirect = chosenTypes.length === 0 || chosenTypes.includes('Direct Hire');
  const wantsRental = chosenTypes.length === 0 || chosenTypes.includes('Rental');
  const shown = chosenPositions.length ? positions.filter((p) => chosenPositions.includes(p.position)) : positions;
  const filtered = filter.count > 0;
  const direct = filtered ? shown.reduce((s, p) => s + (wantsDirect ? p.directHire : 0), 0) : (d?.directHire ?? 0);
  const rental = filtered ? shown.reduce((s, p) => s + (wantsRental ? p.rental : 0), 0) : (d?.rental ?? 0);
  const groups: FilterGroupDef[] = [
    {
      key: 'position',
      label: 'Position',
      values: positions.map((p) => ({ value: p.position, count: String(p.directHire + p.rental) })),
    },
    {
      key: 'type',
      label: 'Employee Type',
      values: [
        { value: 'Direct Hire', count: String(d?.directHire ?? 0) },
        { value: 'Rental', count: String(d?.rental ?? 0) },
      ],
    },
  ];
  return (
    <SectionPanel
      id="h-mp"
      headless={headless}
      title="Manpower"
      subtitle="Workers who booked hours on your Work Packs in the selected dates."
      icon="user"
      actions={
        d ? (
          <SectionFilter
            groups={groups}
            selected={filter.selected}
            onToggle={filter.toggle}
            onSelectAll={filter.selectAll}
            onClear={filter.clear}
          />
        ) : undefined
      }
    >
      <QueryStatus query={read} cards={1} />
      {d && filtered && direct + rental === 0 ? (
        <EmptyState action={{ label: 'Clear all filters', onClick: filter.clear }} />
      ) : d ? (
        <>
          <div className="kpi-grid">
            <KpiTile
              label="Workers with hours"
              dot={PALETTE.primary}
              value={String(filtered ? direct + rental : d.workers)}
              sub="On your Work Packs"
            />
            <KpiTile label="Direct Hire" dot={PALETTE.primary} value={String(direct)} sub="Workers with hours" />
            <KpiTile label="Rental" dot="#b88a00" value={String(rental)} sub="Workers with hours" />
            <KpiTile
              label="On leave"
              dot="#d64545"
              value={d.onLeave !== undefined && !filtered ? String(d.onLeave) : '–'}
              sub={filtered ? 'Not split by position' : 'In the selected dates'}
            />
          </div>
          <ButterflyList
            rows={shown.map((p) => ({
              label: p.position,
              left: wantsDirect ? p.directHire : 0,
              right: wantsRental ? p.rental : 0,
            }))}
          />
        </>
      ) : null}
    </SectionPanel>
  );
}

/** The single block that replaces every section when no project is selected (BPA-127 sc.3; the template's "No project selected"). */
export function NoProjectSelected({ onSelectAll }: { onSelectAll: () => void }) {
  return <EmptyState noProject action={{ label: 'Select all projects', onClick: onSelectAll }} />;
}
