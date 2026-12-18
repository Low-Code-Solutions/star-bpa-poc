import type { components } from '@/services/schema';

// Names for the generated contract types (api/openapi.yaml via schema.d.ts). Use these; never retype a schema by hand.
type Schemas = components['schemas'];

export type Me = Schemas['Me'];
export type TaskSummary = Schemas['TaskSummary'];
export type Task = Schemas['Task'];
export type LookAhead = Schemas['LookAhead'];
export type WorkPackPrintSummary = Schemas['WorkPackPrintSummary'];
export type HourJournalRow = Schemas['HourJournalRow'];
export type FmsHoursExportRow = Schemas['FmsHoursExportRow'];
export type WorkPackListRow = Schemas['WorkPackListRow'];
export type WorkPackStatus = Schemas['WorkPackListRow']['status'];
export type WorkPackDetail = Schemas['WorkPackDetail'];
export type WorkPackWorker = Schemas['WorkPackWorker'];
export type WorkPackHourLine = Schemas['WorkPackHourLine'];
export type WorkPackWeek = Schemas['WorkPackWeek'];
export type WorkPackHistoryPage = Schemas['WorkPackHistoryPage'];
export type WorkPackHistoryItem = Schemas['WorkPackHistoryItem'];
export type OpenTask = Schemas['OpenTask'];
export type AssignmentFileResult = Schemas['AssignmentFileResult'];
export type AssignmentFileRow = Schemas['AssignmentFileRow'];
export type Activity = Schemas['Activity'];
export type Drawing = Schemas['Drawing'];
export type Material = Schemas['Material'];
export type Department = Schemas['Department'];
export type StartWorkPackResponse = Schemas['StartWorkPackResponse'];
export type DigitalTimesheet = Schemas['DigitalTimesheet'];
export type DigitalTimesheetLine = Schemas['DigitalTimesheetLine'];
export type TimesheetLines = Schemas['TimesheetLines'];
export type NewDigitalTimesheetLine = Schemas['NewDigitalTimesheetLine'];
export type DigitalTimesheetLineChange = Schemas['DigitalTimesheetLineChange'];
export type TimesheetFileResult = Schemas['TimesheetFileResult'];
export type TimesheetFileRow = Schemas['TimesheetFileRow'];
export type CompletionReportResult = Schemas['CompletionReportResult'];
export type ProgressWeek = Schemas['ProgressWeek'];
export type WorkpackProgressRow = Schemas['WorkpackProgressRow'];
export type CbsActualsWeek = Schemas['CbsActualsWeek'];
export type CbsActualRow = Schemas['CbsActualRow'];
export type VarianceAlert = Schemas['VarianceAlert'];
export type UnsentLine = Schemas['UnsentLine'];
export type EarnedManhoursWeek = Schemas['EarnedManhoursWeek'];
export type EarnedManhoursRow = Schemas['EarnedManhoursRow'];
export type HoursSubmission = Schemas['HoursSubmission'];
export type HoursSubmissionLine = Schemas['HoursSubmissionLine'];
export type LineAmendment = Schemas['LineAmendment'];
export type PortalUser = Schemas['PortalUser'];
export type Project = Schemas['Project'];
export type ProjectMasterData = Schemas['ProjectMasterData'];
export type Notification = Schemas['Notification'];

// BPA-139 (S1 of BPA-138): the nine dashboard reads of the PR #85 contract (GET /api/v1/me/dashboard/*). Named here; nothing uses them yet (the portal still reads the WireMock demo reads through
// dashboard.types.ts until each read moves to its endpoint, BPA-140 to BPA-144).
export type DashboardWork = Schemas['DashboardWork'];
export type DashboardStatusColumn = Schemas['DashboardStatusColumn'];
export type DashboardRoleCard = Schemas['DashboardRoleCard'];
export type DashboardManHours = Schemas['DashboardManHours'];
export type DashboardManpower = Schemas['DashboardManpower'];
export type DashboardTimeSheets = Schemas['DashboardTimeSheets'];
export type DashboardWorkPackHours = Schemas['DashboardWorkPackHours'];
export type DashboardWorkers = Schemas['DashboardWorkers'];
export type DashboardWorker = Schemas['DashboardWorker'];
export type DashboardProjects = Schemas['DashboardProjects'];
export type DashboardProject = Schemas['DashboardProject'];

// BPA-147: the notification bell
export type Bell = Schemas['Bell'];
export type BellItem = Schemas['BellItem'];
export type ChatMessage = Schemas['ChatMessage'];
export type ChatMessagePage = Schemas['ChatMessagePage'];
export type ChatThreadSummary = Schemas['ChatThreadSummary'];
