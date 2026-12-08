package com.lcs.star.bpa.dashboard;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * The nine lists of the project page (BPA-118 checkpoint 7; decision of the Build Lead, 8 Dec 2026, without the Product Owner's approval). Every query is for ONE project the caller has already been
 * checked against ({@code ProjectScope.require}); each reaches the project through the Work Pack's or the activity's WBS, like the other dashboard reads. Facts only: the portal computes nothing here
 * beyond sums. {@code week} is the last Locked week, or 1900-01-01 when there is none, so "at the week" figures are then empty.
 */
@Repository
class DashboardProjectPageRepository {

    private static final String SCOPE = " JOIN bpa.activity a ON a.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref ";
    private static final String COUNTED = " ('Released', 'In Progress', 'Completed') ";

    private final NamedParameterJdbcTemplate jdbc;

    DashboardProjectPageRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static MapSqlParameterSource p(String project, LocalDate week) {
        return new MapSqlParameterSource("p", project).addValue("week", week);
    }

    record ActivityRow(String activity, String discipline, String facility, String facilityName, String wbs, String cbs, int workpacks, BigDecimal estimated, BigDecimal earned, BigDecimal plan) {
    }

    /** One row per activity of the project: its Work Packs that count, the phase estimate, the stored earned hours at the week and the plan up to the week. */
    List<ActivityRow> activities(String project, LocalDate week) {
        return jdbc.query("SELECT a.activity_ref, a.discipline, a.fac_crpo, a.fac_name, a.wbs_ref, "
                + "(SELECT min(ca.cbs_code_ref) FROM bpa.cbs_activity ca WHERE ca.activity_ref = a.activity_ref) AS cbs, "
                + "(SELECT count(*) FROM bpa.workpack w WHERE w.activity_ref = a.activity_ref AND w.status IN" + COUNTED + ") AS wps, "
                + "coalesce((SELECT sum(ph.manhours) FROM bpa.workpack_phase ph JOIN bpa.workpack w ON w.id = ph.workpack_id WHERE w.activity_ref = a.activity_ref AND w.status IN" + COUNTED + "), 0) AS est, "
                + "(SELECT sum(ap.earned_manhours) FROM bpa.activity_progress ap JOIN bpa.progress_period pp ON pp.id = ap.progress_period_id WHERE ap.activity_ref = a.activity_ref AND pp.week_ending = :week) AS earned, "
                + "(SELECT sum(pw.planned_hours) FROM bpa.activity_plan_week pw WHERE pw.activity_ref = a.activity_ref AND pw.week_ending <= :week) AS plan "
                + "FROM bpa.activity a JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE b.project_ref = :p ORDER BY a.activity_ref", p("" + project, week),
                (rs, i) -> new ActivityRow(rs.getString("activity_ref"), rs.getString("discipline"), rs.getString("fac_crpo"), rs.getString("fac_name"), rs.getString("wbs_ref"), rs.getString("cbs"),
                        rs.getInt("wps"), rs.getBigDecimal("est"), rs.getBigDecimal("earned"), rs.getBigDecimal("plan")));
    }

    record WorkPackRow(String number, String activity, String status, BigDecimal estimated, BigDecimal approvedPct, BigDecimal actual, int workers, LocalDate dateToComplete) {
    }

    /** Every Work Pack of the project: the stored approved percentage at the week (earned = percentage x estimate in the service), all approved hours, the assigned Workers and the date to complete. */
    List<WorkPackRow> workPacks(String project, LocalDate week) {
        return jdbc.query("SELECT w.workpack_number, w.activity_ref, w.status, w.completion_date, "
                + "coalesce((SELECT sum(ph.manhours) FROM bpa.workpack_phase ph WHERE ph.workpack_id = w.id), 0) AS est, "
                + "(SELECT g.approved_pct FROM bpa.workpack_progress g JOIN bpa.progress_period pp ON pp.id = g.progress_period_id WHERE g.workpack_id = w.id AND pp.week_ending <= :week AND g.approved_pct IS NOT NULL "
                + "ORDER BY pp.week_ending DESC LIMIT 1) AS pct, "
                + "coalesce((SELECT sum(l.hours) FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id WHERE t.workpack_id = w.id AND l.status = 'Approved'), 0) AS actual, "
                + "(SELECT count(*) FROM bpa.worker_assignment wa WHERE wa.workpack_id = w.id) AS workers "
                + "FROM bpa.workpack w" + SCOPE + "WHERE b.project_ref = :p ORDER BY w.workpack_number", p(project, week),
                (rs, i) -> new WorkPackRow(rs.getString("workpack_number"), rs.getString("activity_ref"), rs.getString("status"), rs.getBigDecimal("est"), rs.getBigDecimal("pct"), rs.getBigDecimal("actual"),
                        rs.getInt("workers"), rs.getDate("completion_date").toLocalDate()));
    }

    record CrewRow(String workpack, String badgeNo, String name, String position, BigDecimal estimatedHours) {
    }

    List<CrewRow> crew(String project) {
        return jdbc.query("SELECT w.workpack_number, k.employee_ref, k.name, k.role, wa.estimated_hours FROM bpa.worker_assignment wa JOIN bpa.workpack w ON w.id = wa.workpack_id" + SCOPE
                + "JOIN bpa.worker k ON k.id = wa.worker_id WHERE b.project_ref = :p ORDER BY w.workpack_number, k.employee_ref", p(project, LocalDate.of(1900, 1, 1)),
                (rs, i) -> new CrewRow(rs.getString("workpack_number"), rs.getString("employee_ref"), rs.getString("name"), rs.getString("role"), rs.getBigDecimal("estimated_hours")));
    }

    record LineRow(LocalDate workDate, String status, String stage, BigDecimal hours) {
    }

    /** Every time sheet line of the project with its stage (the caller maps it with {@link LineStatus}). */
    List<LineRow> lines(String project) {
        return jdbc.query("SELECT l.work_date, l.status, hs.stage, l.hours FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id "
                + "JOIN bpa.workpack w ON w.id = t.workpack_id" + SCOPE + "LEFT JOIN bpa.hours_submission hs ON hs.id = l.hours_submission_id WHERE b.project_ref = :p ORDER BY l.work_date",
                p(project, LocalDate.of(1900, 1, 1)), (rs, i) -> new LineRow(rs.getDate("work_date").toLocalDate(), rs.getString("status"), rs.getString("stage"), rs.getBigDecimal("hours")));
    }

    record WorkerRow(String badgeNo, String name, String position, boolean agency, String department, String yardSupervisor, String phases, BigDecimal hours) {
    }

    /** The Workers assigned to a Work Pack of the project, with the phases of those Work Packs and their approved hours on the project. */
    List<WorkerRow> workers(String project) {
        return jdbc.query("SELECT k.employee_ref, k.name, k.role, k.agency_flag, k.department_ref, y.supervisor_name, "
                + "(SELECT string_agg(DISTINCT ph.phase, ', ' ORDER BY ph.phase) FROM bpa.worker_assignment wa2 JOIN bpa.workpack w ON w.id = wa2.workpack_id" + SCOPE
                + "JOIN bpa.workpack_phase ph ON ph.workpack_id = w.id WHERE wa2.worker_id = k.id AND b.project_ref = :p) AS phases, "
                + "coalesce((SELECT sum(l.hours) FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id JOIN bpa.workpack w ON w.id = t.workpack_id" + SCOPE
                + "WHERE t.worker_id = k.id AND l.status = 'Approved' AND b.project_ref = :p), 0) AS hours "
                + "FROM bpa.worker k LEFT JOIN bpa.yard y ON y.work_location = k.work_location WHERE EXISTS (SELECT 1 FROM bpa.worker_assignment wa JOIN bpa.workpack w ON w.id = wa.workpack_id" + SCOPE
                + "WHERE wa.worker_id = k.id AND b.project_ref = :p) ORDER BY k.employee_ref", p(project, LocalDate.of(1900, 1, 1)),
                (rs, i) -> new WorkerRow(rs.getString("employee_ref"), rs.getString("name"), rs.getString("role"), rs.getBoolean("agency_flag"), rs.getString("department_ref"),
                        rs.getString("supervisor_name"), rs.getString("phases"), rs.getBigDecimal("hours")));
    }

    record MaterialRow(String number, String status, int lines, String traceability, String drawing, String drawingStatus) {
    }

    /** Per Work Pack: its material lines, the Traceability Number of a reservation on its drawing and material, and the status of the drawing's latest revision. */
    List<MaterialRow> materials(String project) {
        return jdbc.query("SELECT w.workpack_number, w.status, w.drawing_ref, "
                + "(SELECT count(*) FROM bpa.workpack_material m WHERE m.workpack_id = w.id) AS lines, "
                + "(SELECT min(r.traceability_number) FROM bpa.workpack_material m JOIN bpa.material_reservation r ON r.material_ref = m.material_ref AND r.drawing_ref = w.drawing_ref WHERE m.workpack_id = w.id) AS tn, "
                + "(SELECT d.status FROM bpa.drawing_revision d WHERE d.drawing_ref = w.drawing_ref ORDER BY d.registered_at DESC LIMIT 1) AS dstatus "
                + "FROM bpa.workpack w" + SCOPE + "WHERE b.project_ref = :p ORDER BY w.workpack_number", p(project, LocalDate.of(1900, 1, 1)),
                (rs, i) -> new MaterialRow(rs.getString("workpack_number"), rs.getString("status"), rs.getInt("lines"), rs.getString("tn"), rs.getString("drawing_ref"), rs.getString("dstatus")));
    }

    record WeekRow(LocalDate weekEnding, Instant cutOff, String status, BigDecimal earned, BigDecimal plan, BigDecimal actual, String approvedBy, Instant reopenedAt, String reopenedBy, String reopenReason) {
    }

    /** One row per week that holds stored earned hours of the project's activities: earned, the plan up to that week and the approved hours dated in the week (the seven days up to its end). */
    List<WeekRow> weeks(String project) {
        return jdbc.query("SELECT pp.week_ending, pp.cut_off_at, pp.status, pp.week_approved_by, pp.reopened_at, pp.reopened_by, pp.reopen_reason, sum(ap.earned_manhours) AS earned, "
                + "(SELECT sum(pw.planned_hours) FROM bpa.activity_plan_week pw JOIN bpa.activity a2 ON a2.activity_ref = pw.activity_ref JOIN bpa.wbs b2 ON b2.wbs_ref = a2.wbs_ref "
                + "WHERE b2.project_ref = :p AND pw.week_ending <= pp.week_ending) AS plan, "
                + "coalesce((SELECT sum(l.hours) FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id JOIN bpa.workpack w ON w.id = t.workpack_id"
                + " JOIN bpa.activity a3 ON a3.activity_ref = w.activity_ref JOIN bpa.wbs b3 ON b3.wbs_ref = a3.wbs_ref "
                + "WHERE l.status = 'Approved' AND l.work_date BETWEEN pp.week_ending - 6 AND pp.week_ending AND b3.project_ref = :p), 0) AS actual "
                + "FROM bpa.progress_period pp JOIN bpa.activity_progress ap ON ap.progress_period_id = pp.id JOIN bpa.activity a ON a.activity_ref = ap.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
                + "WHERE b.project_ref = :p GROUP BY pp.id ORDER BY pp.week_ending", p(project, LocalDate.of(1900, 1, 1)),
                (rs, i) -> new WeekRow(rs.getDate("week_ending").toLocalDate(), instant(rs.getTimestamp("cut_off_at")), rs.getString("status"), rs.getBigDecimal("earned"), rs.getBigDecimal("plan"),
                        rs.getBigDecimal("actual"), rs.getString("week_approved_by"), instant(rs.getTimestamp("reopened_at")), rs.getString("reopened_by"), rs.getString("reopen_reason")));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }

    record CbsRow(String cbs, String activity, BigDecimal budget, BigDecimal earned, BigDecimal actual, BigDecimal forecast) {
    }

    /**
     * One row per CBS code that has a forecast, over the project's OWN activities of that code only: their budgeted units, their earned hours at the week and their frozen approved hours, with the activities
     * named. The forecast is the code's whole forecast (cbs_forecast has no project column; ASSUMPTION, so it can include other projects' work when a code is shared).
     */
    List<CbsRow> cbs(String project, LocalDate week) {
        return jdbc.query("SELECT ca.cbs_code_ref, string_agg(a.activity_ref, ', ' ORDER BY a.activity_ref) AS activities, sum(a.budgeted_units) AS budget, f.current_forecast_mh, "
                + "sum(coalesce((SELECT sum(ap.earned_manhours) FROM bpa.activity_progress ap JOIN bpa.progress_period pp ON pp.id = ap.progress_period_id WHERE ap.activity_ref = a.activity_ref AND pp.week_ending = :week), 0)) AS earned, "
                + "sum(coalesce((SELECT sum(s.approved_manhours) FROM bpa.cbs_manhour_snapshot s WHERE s.activity_ref = a.activity_ref AND s.cbs_code_ref = ca.cbs_code_ref), 0)) AS actual "
                + "FROM bpa.cbs_activity ca JOIN bpa.activity a ON a.activity_ref = ca.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref JOIN bpa.cbs_forecast f ON f.cbs_code_ref = ca.cbs_code_ref "
                + "WHERE b.project_ref = :p AND f.current_forecast_mh IS NOT NULL GROUP BY ca.cbs_code_ref, f.current_forecast_mh ORDER BY ca.cbs_code_ref", p(project, week),
                (rs, i) -> new CbsRow(rs.getString("cbs_code_ref"), rs.getString("activities"), rs.getBigDecimal("budget"), rs.getBigDecimal("earned"), rs.getBigDecimal("actual"),
                        rs.getBigDecimal("current_forecast_mh")));
    }
}
