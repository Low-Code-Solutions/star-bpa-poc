import type { IconName } from '@/components/common/Icon';

/**
 * The one menu (BPA-126; docs/ui-prototype/03-Personas-all.html, `menuDef` and `NAVR`): Dashboard and My tasks for everyone, then the modules a persona has, always in the
 * order Work Packs, Time sheets, Manpower, Man-hours, Projects. ASSUMPTION: the U-D87 per-role table is not in the repo (Q19); this is the prototype's table. Hiding an item is not
 * security: the backend's 403 is the real check (ADR 0004, ADR 0005).
 */
export type ModuleKey = 'wps' | 'sheets' | 'mp' | 'mh' | 'projects';

export type MenuItem = { key: string; label: string; to: string; icon: IconName };

const MODULES: Record<ModuleKey, MenuItem> = {
  wps: { key: 'wps', label: 'Work Packs', to: '/workpacks', icon: 'wp' },
  sheets: { key: 'sheets', label: 'Time sheets', to: '/timesheets', icon: 'clock' },
  mp: { key: 'mp', label: 'Manpower', to: '/manpower', icon: 'user' },
  mh: { key: 'mh', label: 'Man-hours', to: '/man-hours', icon: 'chart' },
  projects: { key: 'projects', label: 'Projects', to: '/projects', icon: 'folder' },
};

const DASHBOARD: MenuItem = { key: 'home', label: 'Dashboard', to: '/', icon: 'dash' };
const MY_TASKS: MenuItem = { key: 'tasks', label: 'My tasks', to: '/tasks', icon: 'tasks' };
/** BPA-147 checkpoint 5: the Messages page (chat), for every persona but a leadership-only one (ADR 0005). Its badge is the unread count of the bell. */
const MESSAGES: MenuItem = { key: 'messages', label: 'Messages', to: '/messages', icon: 'chat' };
/** The Tasks pending page (BPA-148, Ahsan, 10 Dec 2026: the Dashboard's section 6 on its own page). Leadership's label for the tasks item (BPA-126 scenario 2) opens it; every other persona has it after My tasks. */
const TASKS_PENDING: MenuItem = { key: 'tasksPending', label: 'Tasks pending', to: '/tasks-pending', icon: 'tasks' };

/** The modules of each persona (Camunda group), after Dashboard and My tasks. The `leadership` group exists since BPA-122 (personas.yaml); its menu is stubbed in the tests. */
const MODULES_OF: Record<string, ModuleKey[]> = {
  'time-method-analyst': ['wps', 'mh', 'projects'],
  'project-engineer': ['wps', 'projects'],
  'production-planner': ['wps', 'mp', 'mh', 'projects'],
  'production-team': ['wps', 'sheets', 'mp', 'projects'],
  'workpack-owner': ['wps', 'mh', 'projects'],
  supervisor: ['sheets', 'mp', 'mh', 'projects'],
  timekeeper: ['sheets', 'mp', 'mh', 'projects'],
  'production-supervisor': ['sheets', 'mp', 'mh', 'projects'],
  'ppc-team': ['wps', 'sheets', 'mp', 'mh', 'projects'],
  'project-manager': ['wps', 'mp', 'mh', 'projects'],
  'cost-controller': ['mh', 'projects'],
  leadership: ['wps', 'sheets', 'mp', 'mh', 'projects'],
};

/** A persona whose group is not in the table still gets Dashboard, My tasks and Projects. */
const FALLBACK: ModuleKey[] = ['projects'];

/**
 * The actions of a parent page (the prototype's `TOOLS`, `PARENT` and each persona's `mods` in docs/ui-prototype/03-Personas-all.html; BPA-148, Ahsan, 14 Dec 2026): who gets the pill, on which parent page, and where it goes.
 * An action shows only for a persona that has the parent in its menu, and the parent stays highlighted while it is open. `to` is absent where the portal has no page for the action yet (it is not drawn then;
 * listed for Khitaba). ASSUMPTION: the prototype's per-persona lists are the rule (the U-D87 table is not in the repo, Q19). The sub-page guard (`canOpenSubPage`) is derived from this table, so it is the one place.
 */
export type ActionKey =
  'create' | 'print' | 'schedule' | 'workerAssignments' | 'cbs' | 'journal' | 'fms' | 'weeks' | 'assignments' | 'upload';

export type ActionDef = { key: ActionKey; parent: ModuleKey; label: string; to?: string; personas: string[] };

const ACTIONS: ActionDef[] = [
  { key: 'create', parent: 'wps', label: 'Create Work Pack', to: '/workpacks/new', personas: ['time-method-analyst'] }, // D52
  { key: 'print', parent: 'wps', label: 'Print Work Packs', to: '/workpacks/print', personas: ['time-method-analyst'] },
  { key: 'schedule', parent: 'wps', label: 'Schedule', to: '/workpacks/schedule', personas: ['production-planner'] },
  { key: 'workerAssignments', parent: 'wps', label: 'Worker assignments', personas: ['production-team'] }, // no page yet: the upload is a row of My tasks
  { key: 'cbs', parent: 'mh', label: 'CBS cost alerts', personas: ['project-manager'] }, // no page yet
  { key: 'cbs', parent: 'mh', label: 'By CBS', personas: ['cost-controller'] }, // no page yet
  { key: 'journal', parent: 'mh', label: 'Hour Journal', to: '/man-hours/hour-journal', personas: ['ppc-team'] }, // BPA-148
  { key: 'fms', parent: 'mh', label: 'FMS files', to: '/man-hours/fms-files', personas: ['ppc-team'] }, // BPA-148
  { key: 'weeks', parent: 'projects', label: 'Weekly progress', personas: ['project-manager'] }, // no page yet
  { key: 'assignments', parent: 'projects', label: 'Project assignments', to: '/projects/assignments', personas: ['ppc-team'] },
  { key: 'upload', parent: 'sheets', label: 'Upload hours', personas: ['supervisor'] }, // no page yet: the upload is on Book daily hours
];

/** Sub-pages that have a route behind the guard: the actions that have a page, and the leadership project page (BPA-131, read only). */
const SUB_PAGES: Record<string, string[]> = {
  ...Object.fromEntries(ACTIONS.filter((a) => a.to).map((a) => [a.key, a.personas])),
  project: ['leadership'],
};

function modulesOf(groups: string[]): ModuleKey[] {
  const known = groups.find((g) => MODULES_OF[g]);
  return known ? MODULES_OF[known] : FALLBACK;
}

export function isLeadership(groups: string[]): boolean {
  return groups.includes('leadership');
}

/** BPA-148 (Ahsan, 18 Dec 2026): the Project Manager's menu has no Tasks pending item (the page itself stays on its route). */
const NO_TASKS_PENDING = ['project-manager'];

/** The menu of a session, in order. */
export function menuFor(groups: string[]): MenuItem[] {
  const modules = modulesOf(groups).map((m) => MODULES[m]);
  if (isLeadership(groups)) {
    return [DASHBOARD, TASKS_PENDING, ...modules];
  }
  const pending = groups.some((g) => NO_TASKS_PENDING.includes(g)) ? [] : [TASKS_PENDING];
  return [DASHBOARD, MY_TASKS, ...pending, ...modules, MESSAGES];
}

/** Whether a persona may use chat (the Messages page): every one but a leadership-only user (ADR 0005; the backend's 403 is the real check). */
export function canUseChat(groups: string[]): boolean {
  return !isLeadership(groups);
}

/** Whether a persona has this module (the route guard of the module pages). */
export function canOpenModule(groups: string[], module: ModuleKey): boolean {
  return modulesOf(groups).includes(module);
}

/** The actions of a parent page this persona gets: only when the persona has the parent (the prototype's hasM). */
export function actionsOf(groups: string[], parent: ModuleKey): ActionDef[] {
  return modulesOf(groups).includes(parent)
    ? ACTIONS.filter((a) => a.parent === parent && a.personas.some((p) => groups.includes(p)))
    : [];
}

/** Whether a persona may open this sub-page (Work Packs › Schedule, Projects › Project assignments). */
export function canOpenSubPage(groups: string[], page: keyof typeof SUB_PAGES): boolean {
  return groups.some((g) => SUB_PAGES[page].includes(g));
}

/** Who starts a Work Pack request: the Time & Method Analyst (D52; the "Create Work Pack" pill of the Work Packs page, BPA-146). */
export function canStartWorkPack(groups: string[]): boolean {
  return groups.includes('time-method-analyst');
}

/** The menu item that is current for a path: a sub-page keeps its parent highlighted (the template's `PARENT` map). */
export function currentKey(pathname: string): string {
  if (pathname === '/tasks') {
    return 'tasks';
  }
  if (pathname === '/tasks-pending') {
    return 'tasksPending';
  }
  if (pathname === '/messages' || pathname.startsWith('/messages/')) {
    return 'messages';
  }
  for (const m of Object.values(MODULES)) {
    if (pathname === m.to || pathname.startsWith(`${m.to}/`)) {
      return m.key;
    }
  }
  return pathname === '/' ? 'home' : '';
}
