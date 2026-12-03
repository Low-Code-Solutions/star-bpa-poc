import type { IconName } from '@/components/common/Icon';

/**
 * The one menu (BPA-126; docs/ui-prototype/03-Personas-all.html, `menuDef` and `NAVR`): Dashboard and My tasks for everyone, then the modules a persona has, always in the
 * order Work Packs, Time sheets, Manpower, Man-hours, Projects. ASSUMPTION: the U-D87 per-role table is not in the repo (Q19); this is the prototype's table. Hiding an item is not
 * security: the backend's 403 is the real check (ADR 0004, ADR 0005).
 *
 * BPA-145 (decision of Ahsan, 3 Dec 2026): this file is the ONE place that says which persona may open what: the sidebar (`menuFor`), the route guards (`canOpenModule`, `canOpenSubPage`) and every page
 * action (`can`) read it. A hidden item is not rendered at all. Where the prototype shows an item the backend refuses (leadership with Work Packs, Time sheets, Manpower and Man-hours) the backend wins
 * and the item is not offered. `backendAccess.json` holds the backend's rule per read; the tests fail when a page or menu item of a persona calls a read that file refuses.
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
/**
 * The modules of each persona (Camunda group), after Dashboard and My tasks. `leadership` (BPA-122) has Projects only: every other read of the other four modules is refused for it by
 * `LeadershipScopeFilter`, and it has no tasks (BPA-145). Its Dashboard and its project pages are its own.
 */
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
  leadership: ['projects'],
};

/** A persona whose group is not in the table still gets Dashboard, My tasks and Projects. */
const FALLBACK: ModuleKey[] = ['projects'];

/** The page actions: who may use each (BPA-145; ASSUMPTION until Khitaba confirms, each row also matches the backend's rule for the read or write behind it). */
export type ActionKey =
  | 'createWorkPack'
  | 'printWorkPacks'
  | 'printList'
  | 'uploadAssignmentFile'
  | 'projectAssignments'
  | 'bookHours'
  | 'reopenWeek'
  | 'varianceAlerts';
const ACTIONS_OF: Record<ActionKey, string[]> = {
  createWorkPack: ['time-method-analyst'], // POST /workpacks
  printWorkPacks: ['time-method-analyst'], // the link on the Work Packs page (the backend also lets production-planner and production-team print: hidden by design)
  printList: ['time-method-analyst', 'production-planner', 'production-team'], // the prints list on the Dashboard
  uploadAssignmentFile: ['production-team'],
  projectAssignments: ['ppc-team'],
  bookHours: ['supervisor'], // U-D104: only the Supervisor books
  reopenWeek: ['project-manager'],
  varianceAlerts: ['cost-controller', 'project-manager'],
};

/** Sub-pages that are an action of a parent page: who may open them (the template's tools; ASSUMPTION for Schedule: production-planner only, Q-S). */
const SUB_PAGES: Record<string, string[]> = {
  schedule: ['production-planner'],
  assignments: ACTIONS_OF.projectAssignments,
  print: ACTIONS_OF.printWorkPacks,
  project: ['leadership'], // BPA-131: a project on one page, read only
};

function modulesOf(groups: string[]): ModuleKey[] {
  const known = groups.find((g) => MODULES_OF[g]);
  return known ? MODULES_OF[known] : FALLBACK;
}

export function isLeadership(groups: string[]): boolean {
  return groups.includes('leadership');
}

/**
 * The menu of a session, in order. Leadership has no tasks (the read is refused), so no My tasks item (BPA-145). A user in several groups follows the first known group for the modules and gets no
 * My tasks item if any group is leadership (plan BPA-145, Q6: kept as it was; the backend only restricts a user whose sole known group is leadership).
 */
export function menuFor(groups: string[]): MenuItem[] {
  const modules = modulesOf(groups).map((m) => MODULES[m]);
  return isLeadership(groups) ? [DASHBOARD, ...modules] : [DASHBOARD, MY_TASKS, ...modules];
}

/** Whether a persona has this module (the route guard of the module pages). */
export function canOpenModule(groups: string[], module: ModuleKey): boolean {
  return modulesOf(groups).includes(module);
}

/** Whether a persona may open this sub-page (Work Packs › Schedule, Projects › Project assignments). */
export function canOpenSubPage(groups: string[], page: keyof typeof SUB_PAGES): boolean {
  return groups.some((g) => SUB_PAGES[page].includes(g));
}

/** Whether a persona may use this page action (the button or link is not rendered otherwise). */
export function can(groups: string[], action: ActionKey): boolean {
  return groups.some((g) => ACTIONS_OF[action].includes(g));
}

/** The menu item that is current for a path: a sub-page keeps its parent highlighted (the template's `PARENT` map). */
export function currentKey(pathname: string): string {
  if (pathname === '/tasks') {
    return 'tasks';
  }
  for (const m of Object.values(MODULES)) {
    if (pathname === m.to || pathname.startsWith(`${m.to}/`)) {
      return m.key;
    }
  }
  return pathname === '/' ? 'home' : '';
}
