import type {
  DashboardManHours,
  DashboardManpower,
  DashboardWorker,
  DashboardWorkers,
  DashboardRoleCard,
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

/** One time sheet of the demo "Time sheets" block (BPA-130). Its Yard Supervisor has no source in the POC: demo data only. */
export type TimeSheetRow = {
  id: string;
  workpackNumber: string;
  yardSupervisor: string;
  workDate: string;
  hours: number;
  status: string;
  phase: string;
};

/** `yardSupervisors` lists every Yard Supervisor, so one with no time sheet in the dates can still be picked (count 0). */
export type DashboardTimeSheets = { from: string; to: string; yardSupervisors: string[]; rows: TimeSheetRow[] };

export type { DashboardWorkPackHours };

export type { DashboardWorkers, DashboardWorker };
/** One Worker of the Workers table: the generated row (the number of Work Packs, never their list). */
export type WorkerRow = DashboardWorkers['rows'][number];
export type WorkerHoursRow = DashboardWorker['hours'][number];
export type WorkerTimeSheetRow = DashboardWorker['timeSheets'][number];

/** One row of the Leadership Project list (BPA-131; 02-Leadership-dashboard.html, the Project list). WireMock demo data: no project read exists (C20). `health` has no rule and no source: the stub carries the text. */
export type ProjectListRow = {
  projectRef: string;
  name: string;
  stage: string;
  health: string;
  facilityType: string;
  crpoNo: string;
  live: boolean;
  workpacks: number;
  estimatedHours: number;
  earnedPct: number;
  deltaHours: number;
  actualHours: number;
};
export type DashboardProjects = { rows: ProjectListRow[] };

/** The sections of a project on one page (BPA-131); every field is the template's column. */
export type ProjectTotals = {
  estimatedHours: number;
  workpacks: number;
  earnedHours: number;
  earnedPct: number;
  week: number;
  planHours: number;
  deltaHours: number;
  actualHours: number;
  actualWeek: number;
};
export type DashboardProject = {
  projectRef: string;
  name: string;
  stage: string;
  health: string;
  facilityType: string;
  crpoNo: string;
  live: boolean;
  totals?: ProjectTotals;
  facilities?: {
    facility: string;
    name: string;
    activities: number;
    workpacks: number;
    estimatedHours: number;
    earnedPct: number;
  }[];
  activities?: {
    activity: string;
    discipline: string;
    facility: string;
    wbs: string;
    cbs: string;
    workpacks: number;
    estimatedHours: number;
    earnedPct: number;
    planPct: number;
    deltaHours: number;
  }[];
  workpacks?: {
    workpackNumber: string;
    activity: string;
    status: string;
    estimatedHours: number;
    earnedHours: number;
    actualHours: number;
    workers: number;
    dateToComplete: string;
  }[];
  hoursByWeek?: {
    week: string;
    draft: number;
    withTimekeeper: number;
    withProductionSupervisor: number;
    withPpcTeam: number;
    returned: number;
    approved: number;
  }[];
  workers?: {
    badgeNo: string;
    name: string;
    position: string;
    employeeType: string;
    department: string;
    yardSupervisor: string;
    workpackPhase: string;
    hours: number;
  }[];
  materials?: {
    workpackNumber: string;
    status: string;
    materials: string;
    traceabilityNo: string;
    drawing: string;
    drawingStatus: string;
    revisionNotice: string;
  }[];
  weeklyProgress?: {
    week: string;
    cutOff: string;
    earnedPct: number;
    planPct: number;
    earnedCumulative: number;
    actualInWeek: number;
    status: string;
  }[];
  cbs?: {
    cbs: string;
    activity: string;
    budgetHours: number;
    earnedHours: number;
    actualHours: number;
    forecastHours: number;
    varianceHours: number;
  }[];
  history?: { week: string; event: string }[];
};

export type DashboardQuery = { from?: string; to?: string; project?: string[] };

type Get<T> = {
  parameters: { query?: DashboardQuery; header?: never; path?: never; cookie?: never };
  requestBody?: never;
  responses: { 200: { headers: Record<string, unknown>; content: { 'application/json': T } } };
};
type GetProject = {
  parameters: { query: { projectRef: string }; header?: never; path?: never; cookie?: never };
  requestBody?: never;
  responses: { 200: { headers: Record<string, unknown>; content: { 'application/json': DashboardProject } } };
};
type PathItem<T> = {
  parameters: { query?: never; header?: never; path?: never; cookie?: never };
  get: Get<T>;
  put?: never;
  post?: never;
  delete?: never;
  options?: never;
  head?: never;
  patch?: never;
  trace?: never;
};

/** The `paths` of the mock client (openapi-fetch). */
export interface DashboardPaths {
  '/api/v1/me/dashboard/time-sheets': PathItem<DashboardTimeSheets>;
  '/api/v1/me/dashboard/projects': PathItem<DashboardProjects>;
  '/api/v1/me/dashboard/project': Omit<PathItem<DashboardProject>, 'get'> & { get: GetProject };
}
