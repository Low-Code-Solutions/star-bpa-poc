package com.lcs.star.bpa;

import java.time.Instant;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Test helper (BPA-140): the rows the three dashboard reads count, written by SQL on top of the reference seed (activities A-2201 and A-2202 of PRJ-139, A-2206 of PRJ-140, the 12 Workers).
 * {@link #reset()} empties the POC-owned tables that hang off the Work Pack and the progress period, and the plan table, and nothing of the reference data. Work Pack numbers WP-91xxxx.
 * A time sheet line needs a journal line and a time sheet, and a non-Draft line needs a submission: {@link #line} creates what is missing. Submission rounds: Approved 1, Returned 2, Rejected 3,
 * Ppc 4, ProductionSupervisor 5, Timekeeper 6 (one submission per Work Pack and type, as the seed does).
 */
final class DashboardFixture {

    private static final AtomicLong KEYS = new AtomicLong(9_500_000_000_000L);
    private final JdbcTemplate jdbc;

    DashboardFixture(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    void reset() {
        jdbc.execute("TRUNCATE bpa.workpack, bpa.progress_period, bpa.activity_plan_week, bpa.hours_month_lock CASCADE");
    }

    /** BPA-141: no leave, and only E2001 an agency Worker (the reference seed's values), so a test sets what it needs. */
    void resetWorkers() {
        jdbc.execute("TRUNCATE bpa.worker_leave");
        jdbc.execute("UPDATE bpa.worker SET agency_flag = (employee_ref = 'E2001')");
    }

    void agency(String workerRef, boolean agency) {
        jdbc.update("UPDATE bpa.worker SET agency_flag = ? WHERE employee_ref = ?", agency, workerRef);
    }

    void leave(String workerRef, String from, String to) {
        jdbc.update("INSERT INTO bpa.worker_leave (worker_id, leave_from, leave_to, created_by, updated_by) SELECT id, DATE '" + from + "', DATE '" + to + "', 'test', 'test' FROM bpa.worker WHERE employee_ref = ?",
                workerRef);
    }

    /**
     * BPA-142: no yard rows, and the 12 Workers back in the reference seed's yards (Yard A: E1021, E1099, E1201, E1202, E1205, E1207; Yard B: the rest). Called only by the time sheets test class; reset() and
     * resetWorkers() are shared with other classes and are not changed.
     */
    void resetYards() {
        jdbc.execute("TRUNCATE bpa.yard");
        jdbc.execute("UPDATE bpa.worker SET work_location = CASE WHEN employee_ref IN ('E1021','E1099','E1201','E1202','E1205','E1207') THEN 'Yard A' ELSE 'Yard B' END");
    }

    void yard(String location, String supervisorRef, String supervisorName) {
        jdbc.update("INSERT INTO bpa.yard (work_location, supervisor_employee_ref, supervisor_name, created_by, updated_by) VALUES (?, ?, ?, 'test', 'test')", location, supervisorRef, supervisorName);
    }

    /** Sets the Worker's work location; null clears it. */
    void workLocation(String workerRef, String locationOrNull) {
        jdbc.update("UPDATE bpa.worker SET work_location = ? WHERE employee_ref = ?", locationOrNull, workerRef);
    }

    /** A Work Pack on the activity (its project follows the activity's WBS). */
    void workpack(String number, String activity, String status, String assignmentState) {
        String drawing = activity.equals("A-2206") ? "DWG-140" : "DWG-118";
        jdbc.update("INSERT INTO bpa.workpack (workpack_number, activity_ref, drawing_ref, department_ref, completion_date, status, assignment_state, process_instance_key, created_by, updated_by) "
                + "VALUES (?, ?, ?, 'Fabrication', DATE '2026-12-20', ?, ?, ?, 'test', 'test')", number, activity, drawing, status, assignmentState, KEYS.incrementAndGet());
    }

    void phase(String number, String phase, double manhours) {
        jdbc.update("INSERT INTO bpa.workpack_phase (workpack_id, phase, manhours, created_by, updated_by) SELECT id, ?, ?, 'test', 'test' FROM bpa.workpack WHERE workpack_number = ?",
                phase, manhours, number);
    }

    void schedule(String number) {
        jdbc.update("INSERT INTO bpa.workpack_schedule (workpack_id, planned_start_date, planned_end_date, scheduled_by, created_by, updated_by) "
                + "SELECT id, DATE '2026-11-10', DATE '2026-11-30', 'production-planner', 'test', 'test' FROM bpa.workpack WHERE workpack_number = ?", number);
    }

    void signOff(String number, Instant at) {
        jdbc.update("INSERT INTO bpa.release_signoff (workpack_id, task_key, decision, signed_off_by, signed_off_at, created_by, updated_by) "
                + "SELECT id, ?, 'Approved', 'project-engineer', ?, 'test', 'test' FROM bpa.workpack WHERE workpack_number = ?", KEYS.incrementAndGet(), java.sql.Timestamp.from(at), number);
    }

    void setUpdatedAt(String number, Instant at) {
        jdbc.update("UPDATE bpa.workpack SET updated_at = ? WHERE workpack_number = ?", java.sql.Timestamp.from(at), number);
    }

    /** One hour line. {@code type} is Draft, TK, PS, Ppc (Submitted at that stage), Approved, Returned or Rejected. {@code submittedAt} is the submission's time (null: 2026-11-16 06:00 UTC). */
    void line(String number, String worker, String date, String phase, double hours, String type, Instant submittedAt) {
        jdbc.update("INSERT INTO bpa.hour_journal_header (workpack_id, estimated_manhours, locked, created_by, updated_by) SELECT id, 100, true, 'test', 'test' FROM bpa.workpack WHERE workpack_number = ? "
                + "ON CONFLICT (workpack_id) DO NOTHING", number);
        jdbc.update("INSERT INTO bpa.hour_journal_line (header_id, worker_id, role, designation, estimated_hours, created_by, updated_by) SELECT h.id, k.id, k.role, k.designation, 40, 'test', 'test' "
                + "FROM bpa.hour_journal_header h JOIN bpa.workpack w ON w.id = h.workpack_id, bpa.worker k WHERE w.workpack_number = ? AND k.employee_ref = ? ON CONFLICT (header_id, worker_id) DO NOTHING", number, worker);
        jdbc.update("INSERT INTO bpa.digital_timesheet (worker_id, workpack_id, journal_line_id, project_ref, wbs_ref, activity_ref, created_by, updated_by) "
                + "SELECT k.id, w.id, jl.id, b.project_ref, b.wbs_ref, w.activity_ref, 'test', 'test' FROM bpa.workpack w JOIN bpa.activity a ON a.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
                + "JOIN bpa.hour_journal_header h ON h.workpack_id = w.id JOIN bpa.hour_journal_line jl ON jl.header_id = h.id JOIN bpa.worker k ON k.id = jl.worker_id "
                + "WHERE w.workpack_number = ? AND k.employee_ref = ? ON CONFLICT (worker_id, workpack_id) DO NOTHING", number, worker);
        String status = switch (type) {
            case "Draft" -> "Draft";
            case "TK", "PS", "Ppc" -> "Submitted";
            default -> type;
        };
        Integer round = switch (type) {
            case "Approved" -> 1;
            case "Returned" -> 2;
            case "Rejected" -> 3;
            case "Ppc" -> 4;
            case "PS" -> 5;
            case "TK" -> 6;
            default -> null;
        };
        if (round != null) {
            String stage = switch (type) {
                case "TK" -> "Timekeeper";
                case "PS" -> "ProductionSupervisor";
                case "Ppc" -> "Ppc";
                default -> "Closed";
            };
            String outcome = switch (type) {
                case "Approved", "Returned", "Rejected" -> type;
                default -> null;
            };
            Instant when = submittedAt != null ? submittedAt : Instant.parse("2026-11-16T06:00:00Z");
            jdbc.update("INSERT INTO bpa.hours_submission (workpack_id, process_instance_key, round_no, submitted_by, submitted_at, stage, outcome, created_by, updated_by) "
                    + "SELECT id, ?, ?, 'supervisor', ?, ?, ?, 'test', 'test' FROM bpa.workpack WHERE workpack_number = ? ON CONFLICT (process_instance_key, round_no) DO NOTHING",
                    keyOf(number), round, java.sql.Timestamp.from(when), stage, outcome, number);
        }
        jdbc.update("INSERT INTO bpa.digital_timesheet_line (digital_timesheet_id, work_date, phase, hours, status, hours_submission_id, created_by, updated_by) "
                + "SELECT t.id, DATE '" + date + "', ?, ?, ?, (SELECT hs.id FROM bpa.hours_submission hs WHERE hs.workpack_id = w.id AND hs.round_no = ?), 'test', 'test' "
                + "FROM bpa.digital_timesheet t JOIN bpa.workpack w ON w.id = t.workpack_id JOIN bpa.worker k ON k.id = t.worker_id WHERE w.workpack_number = ? AND k.employee_ref = ?",
                phase, hours, status, round, number, worker);
    }

    /** The previous step's decision, which is when a submission entered the next stage. */
    void decision(String number, String type, String step, String decision, Instant at) {
        int round = switch (type) {
            case "PS" -> 5;
            case "Ppc" -> 4;
            default -> 1;
        };
        jdbc.update("INSERT INTO bpa.hours_decision (hours_submission_id, step, decision, task_key, decided_by, decided_at, created_by, updated_by) "
                + "SELECT hs.id, ?, ?, ?, 'test', ?, 'test', 'test' FROM bpa.hours_submission hs JOIN bpa.workpack w ON w.id = hs.workpack_id WHERE w.workpack_number = ? AND hs.round_no = ?",
                step, decision, KEYS.incrementAndGet(), java.sql.Timestamp.from(at), number, round);
    }

    void period(String weekEnding, String status) {
        jdbc.update("INSERT INTO bpa.progress_period (week_ending, cut_off_at, status, locked_at, week_approved_by, week_approved_at, process_instance_key, created_by, updated_by) "
                + "VALUES (DATE '" + weekEnding + "', TIMESTAMPTZ '" + weekEnding + " 20:59:00+00', ?, " + (status.equals("Locked") ? "TIMESTAMPTZ '" + weekEnding + " 22:00:00+00'" : "NULL") + ", "
                + (status.equals("Locked") ? "'project-manager', TIMESTAMPTZ '" + weekEnding + " 21:30:00+00'" : "NULL, NULL") + ", ?, 'test', 'test')", status, KEYS.incrementAndGet());
    }

    void progress(String number, String weekEnding, Double approved, double previous) {
        jdbc.update("INSERT INTO bpa.workpack_progress (workpack_id, progress_period_id, reported_pct, approved_pct, previous_pct, rule_result, created_by, updated_by) "
                + "SELECT w.id, p.id, ?, ?, ?, ?, 'test', 'test' FROM bpa.workpack w, bpa.progress_period p WHERE w.workpack_number = ? AND p.week_ending = DATE '" + weekEnding + "'",
                approved, approved, previous, approved == null ? null : "Accepted", number);
    }

    void activityProgress(String activity, String weekEnding, double actualPct, Double earned) {
        jdbc.update("INSERT INTO bpa.activity_progress (activity_ref, progress_period_id, actual_pct, budgeted_units, earned_manhours, created_by, updated_by) "
                + "SELECT a.activity_ref, p.id, ?, a.budgeted_units, ?, 'test', 'test' FROM bpa.activity a, bpa.progress_period p WHERE a.activity_ref = ? AND p.week_ending = DATE '" + weekEnding + "'",
                actualPct, earned, activity);
    }

    void planWeek(String activity, String weekEnding, double hours) {
        jdbc.update("INSERT INTO bpa.activity_plan_week (activity_ref, week_ending, planned_hours, created_by, updated_by) VALUES (?, DATE '" + weekEnding + "', ?, 'test', 'test')", activity, hours);
    }

    /** BPA-118: a second Returned submission of the Work Pack (round 7), so a Returned line counts two returns. */
    void returnedAgain(String number) {
        jdbc.update("INSERT INTO bpa.hours_submission (workpack_id, process_instance_key, round_no, submitted_by, submitted_at, stage, outcome, created_by, updated_by) "
                + "SELECT id, ?, 7, 'supervisor', now(), 'Closed', 'Returned', 'test', 'test' FROM bpa.workpack WHERE workpack_number = ?", keyOf(number), number);
    }

    /** BPA-118: a retraction request on the Work Pack's progress row of the week; {@code decision} null = waiting. */
    void retraction(String number, String weekEnding, String decision) {
        jdbc.update("INSERT INTO bpa.progress_retraction (workpack_progress_id, requested_by, reason, approved_pct, decision, decision_reason, decided_by, decided_at, task_key, created_by, updated_by) "
                + "SELECT g.id, 'production-supervisor', 'Synthetic reason', 30, ?, NULL, CASE WHEN ?::text IS NULL THEN NULL ELSE 'project-manager' END, CASE WHEN ?::text IS NULL THEN NULL ELSE now() END, ?, 'test', 'test' "
                + "FROM bpa.workpack_progress g JOIN bpa.workpack w ON w.id = g.workpack_id JOIN bpa.progress_period p ON p.id = g.progress_period_id WHERE w.workpack_number = ? AND p.week_ending = DATE '" + weekEnding + "'",
                decision, decision, decision, KEYS.incrementAndGet(), number);
    }

    /** BPA-118: one row of an FMS completion report for the Work Pack, with the given outcome ("Read" or the first rule it failed). */
    void completionRow(String number, String outcome) {
        jdbc.update("INSERT INTO bpa.completion_report (progress_period_id, file_name, sha256, uploaded_by, received_at, created_by, updated_by) "
                + "SELECT p.id, 'synthetic.xlsx', 'x', 'ppc-team', now(), 'test', 'test' FROM bpa.progress_period p ORDER BY p.week_ending LIMIT 1");
        jdbc.update("INSERT INTO bpa.completion_report_row (completion_report_id, row_number, workpack_number, completion_pct_raw, actual_hours_raw, outcome, source, created_by, updated_by) "
                + "SELECT c.id, (SELECT count(*) + 1 FROM bpa.completion_report_row), ?, '40', '10', ?, 'FMS', 'test', 'test' FROM bpa.completion_report c ORDER BY c.created_at DESC LIMIT 1", number, outcome);
    }

    private long keyOf(String number) {
        return 9_600_000_000_000L + Long.parseLong(number.substring(3));
    }
}
