-- BPA-148: indexes on the foreign-key columns the dashboard reads join on. The prototype dataset (about 140,000 day lines)
-- made the Waiting and Time sheet reads take 6 to 24 seconds without them. Indexes only: no table or column changes.
CREATE INDEX IF NOT EXISTS digital_timesheet_line_submission_idx ON bpa.digital_timesheet_line (hours_submission_id);
CREATE INDEX IF NOT EXISTS digital_timesheet_line_status_date_idx ON bpa.digital_timesheet_line (status, work_date);
CREATE INDEX IF NOT EXISTS digital_timesheet_workpack_idx ON bpa.digital_timesheet (workpack_id);
CREATE INDEX IF NOT EXISTS hours_decision_submission_idx ON bpa.hours_decision (hours_submission_id);
CREATE INDEX IF NOT EXISTS workpack_progress_period_idx ON bpa.workpack_progress (progress_period_id);
CREATE INDEX IF NOT EXISTS workpack_progress_workpack_idx ON bpa.workpack_progress (workpack_id);
CREATE INDEX IF NOT EXISTS activity_progress_period_idx ON bpa.activity_progress (progress_period_id);
CREATE INDEX IF NOT EXISTS workpack_phase_workpack_idx ON bpa.workpack_phase (workpack_id);
CREATE INDEX IF NOT EXISTS workpack_schedule_workpack_idx ON bpa.workpack_schedule (workpack_id);
CREATE INDEX IF NOT EXISTS release_signoff_workpack_idx ON bpa.release_signoff (workpack_id);
CREATE INDEX IF NOT EXISTS activity_wbs_idx ON bpa.activity (wbs_ref);
CREATE INDEX IF NOT EXISTS wbs_project_idx ON bpa.wbs (project_ref);
