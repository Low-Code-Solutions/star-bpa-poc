/**
 * BPA-127: the three persona dashboard reads the plan proposes (docs plan BPA-127 section 3; OpenAPI 3.1 draft, not yet in api/openapi.yaml). Until the backend has them (step 2) they are
 * read from WireMock through /mock (decision of Ahsan, 30 Nov 2026), so these types are written by hand from the draft; step 2 moves them into the contract and generates them.
 * An absent property means "no value" (no nullable).
 */
export type RoleCard = {
  group: string;
  task: string;
  count: number;
  unit: 'Work Packs' | 'Time sheets' | 'Weeks';
  oldestWaitHours?: number;
};

export type StatusColumn = { status: 'Draft' | 'Released' | 'In Progress'; count: number; roles: RoleCard[] };

export type DashboardWork = {
  from: string;
  to: string;
  statuses: StatusColumn[];
  progress?: { gainedLastWeekPoints?: number; lastWeekEnding?: string; earnedHours?: number; estimatedHours?: number };
  tasksPending: { type: string; value: number; unit: 'count' | 'hours' }[];
};

export type PhaseRow = { phase: string; estimatedHours: number; earnedHours?: number; actualHours?: number };

export type DashboardManHours = {
  from: string;
  to: string;
  workpacks: number;
  estimatedHours: number;
  planHours?: number;
  earnedHours?: number;
  actualHours?: number;
  phases?: PhaseRow[];
};

export type PositionRow = { position: string; directHire: number; rental: number };

export type DashboardManpower = {
  from: string;
  to: string;
  workers: number;
  directHire: number;
  rental: number;
  onLeave?: number;
  positions?: PositionRow[];
};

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

/** One Work Pack of the Man-hours table (BPA-136). No read gives man-hours per Work Pack (C20): demo data only. */
export type WorkPackHoursRow = {
  workpackNumber: string;
  projectRef: string;
  phases: string[];
  estimatedHours: number;
  earnedHours: number;
  actualHours: number;
};
export type DashboardWorkPackHours = { from: string; to: string; rows: WorkPackHoursRow[] };

/** One Worker of the Manpower table (BPA-136). Workers are myPeople data and no read exists: demo data only. The row carries the number of Work Packs, never their list. */
export type WorkerRow = {
  badgeNo: string;
  name: string;
  position: string;
  employeeType: string;
  workpackCount: number;
  hours: number;
  onLeave: boolean;
};
export type DashboardWorkers = { from: string; to: string; rows: WorkerRow[] };

/** One line of "Hours by Work Pack and phase" on the Worker detail (BPA-133): approved hours and the hours still in approval (plan section 4). */
export type WorkerHoursRow = {
  workpackNumber: string;
  projectRef: string;
  phase: string;
  approvedHours: number;
  inApprovalHours: number;
};
export type WorkerTimeSheetRow = {
  id: string;
  workDate: string;
  workpackNumber: string;
  phase: string;
  hours: number;
  status: string;
};
/** The Worker detail (BPA-133): myPeople fields (read-only copy), leave today and the Worker's hours and time sheet lines. WireMock demo data: no endpoint reads a Worker (C20). */
export type DashboardWorker = {
  badgeNo: string;
  name: string;
  position: string;
  employeeType: string;
  department: string;
  onLeave: boolean;
  hours: WorkerHoursRow[];
  timeSheets: WorkerTimeSheetRow[];
};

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
type GetWorker = {
  parameters: { query: { badgeNo: string }; header?: never; path?: never; cookie?: never };
  requestBody?: never;
  responses: { 200: { headers: Record<string, unknown>; content: { 'application/json': DashboardWorker } } };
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
  '/api/v1/me/dashboard/work': PathItem<DashboardWork>;
  '/api/v1/me/dashboard/man-hours': PathItem<DashboardManHours>;
  '/api/v1/me/dashboard/manpower': PathItem<DashboardManpower>;
  '/api/v1/me/dashboard/time-sheets': PathItem<DashboardTimeSheets>;
  '/api/v1/me/dashboard/work-pack-hours': PathItem<DashboardWorkPackHours>;
  '/api/v1/me/dashboard/workers': PathItem<DashboardWorkers>;
  '/api/v1/me/dashboard/worker': Omit<PathItem<DashboardWorker>, 'get'> & { get: GetWorker };
  '/api/v1/me/dashboard/projects': PathItem<DashboardProjects>;
  '/api/v1/me/dashboard/project': Omit<PathItem<DashboardProject>, 'get'> & { get: GetProject };
}
