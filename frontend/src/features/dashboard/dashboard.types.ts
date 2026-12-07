import type {
  DashboardManHours,
  DashboardManpower,
  DashboardProject,
  DashboardProjects,
  DashboardWorker,
  DashboardWorkers,
  DashboardRoleCard,
  DashboardTimeSheets,
  DashboardStatusColumn,
  DashboardWork,
  DashboardWorkPackHours,
} from '@/types/api';
/**
 * BPA-127: the three persona dashboard reads the plan proposes (docs plan BPA-127 section 3; OpenAPI 3.1 draft, not yet in api/openapi.yaml). Until the backend has them (step 2) they are
 * read from WireMock through /mock (decision of Ahsan, 30 Nov 2026), so these types are written by hand from the draft; step 2 moves them into the contract and generates them.
 * An absent property means "no value" (no nullable).
 */
export type RoleCard = DashboardRoleCard;
export type StatusColumn = DashboardStatusColumn;
export type { DashboardWork, DashboardManHours };

export type { DashboardManpower };
export type PositionRow = NonNullable<DashboardManpower['positions']>[number];

/** The Time sheets read (BPA-142): the generated type. `yardSupervisors` lists every Yard Supervisor, so one with no time sheet in the dates can still be picked; a row's `yardSupervisor` is absent when its Worker's yard has none. */
export type { DashboardTimeSheets };
export type TimeSheetRow = DashboardTimeSheets['rows'][number];

export type { DashboardWorkPackHours };

export type { DashboardWorkers, DashboardWorker };
/** One Worker of the Workers table: the generated row (the number of Work Packs, never their list). */
export type WorkerRow = DashboardWorkers['rows'][number];
export type WorkerHoursRow = DashboardWorker['hours'][number];
export type WorkerTimeSheetRow = DashboardWorker['timeSheets'][number];

/** The Leadership Project list and the project page (BPA-143, built by BPA-118 checkpoint 2): the generated types. An absent property means "no value" (no nullable): a project that is not live has identity only, and the nine sections of the page are absent until checkpoint 7. */
export type { DashboardProjects, DashboardProject };
export type ProjectListRow = DashboardProjects['rows'][number];
export type ProjectTotals = NonNullable<DashboardProject['totals']>;

export type DashboardQuery = { from?: string; to?: string; project?: string[] };
