/** Work Pack phases, FRD-7 §7.4. */
export const PHASES = ['Engineering', 'Cutting', 'Welding', 'Finishing'];

/** BPMN element IDs of the user tasks the portal has a screen for (Process_PPC_WorkPackAssignment). */
export const USER_TASKS = {
  createWorkPack: 'UserTask_CreateWorkPack',
  confirmWorkPack: 'UserTask_ConfirmWorkPack',
  signOffRelease: 'UserTask_SignOffRelease',
  scheduleWorkPack: 'UserTask_ScheduleWorkPack',
  // Process_PPC_TimesheetToProgress (Epic 2, BPA-50)
  bookHours: 'UserTask_BookHours',
  // BPA-53
  validateHours: 'UserTask_ValidateHours',
  // BPA-56
  approveHoursProduction: 'UserTask_ApproveHoursProduction',
  // BPA-57
  approveHoursPpc: 'UserTask_ApproveHoursPpc',
  // BPA-58
  sendHoursToFms: 'UserTask_SendHoursToFms',
  // BPA-59
  uploadCompletionReport: 'UserTask_UploadCompletionReport',
  // BPA-60
  approveCompletion: 'UserTask_ApproveCompletion',
  // BPA-63
  approveRetraction: 'UserTask_ApproveRetraction',
  // BPA-64
  reviewActualManhours: 'UserTask_ReviewActualManhours',
  // BPA-66
  approveWeeklyProgress: 'UserTask_ApproveWeeklyProgress',
} as const;

/**
 * BPA-135: the daily hours limit the Book hours day view draws ("of 16 h max", "Over 16 h"). ASSUMPTION: no endpoint returns the backend's app.daily-hours-limit, so React keeps its
 * own copy; it is display-only, the backend checks the limit on every save and at send (ADR 0006) and its refusal is shown next to the row.
 */
export const DAILY_HOURS_LIMIT = 16;
