package com.lcs.star.bpa.dashboard;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * SQL of the Time sheets read (BPA-142): the lines of the user's projects in a range, each with its Worker's yard supervisor, and the list of every Yard Supervisor. Scoped by
 * {@code project_ref IN (:projects)} through workpack, activity and WBS like the other dashboard reads; callers return before calling with no project. Nothing is written.
 */
@Repository
class DashboardTimeSheetRepository {

    /** One line: the stored status and the submission stage are mapped by {@link LineStatus}; {@code yardSupervisor} is null when the Worker's yard has no supervisor row. */
    record SheetRow(String id, String workpackNumber, LocalDate workDate, BigDecimal hours, String phase, String status, String stage, String yardSupervisor, Instant entered, int returned, String projectRef, String returnedBy, String returnReason) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    DashboardTimeSheetRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Lines dated in the range ({@code BETWEEN}, so both end dates count), any status but Rejected, oldest first. */
    List<SheetRow> rows(List<String> projects, LocalDate from, LocalDate to) {
        return jdbc.query("SELECT l.id, w.workpack_number, l.work_date, l.hours, l.phase, l.status, hs.stage, y.supervisor_name, coalesce(d.decided_at, hs.submitted_at) AS entered, "
                + "(SELECT count(*) FROM bpa.hours_submission x WHERE x.workpack_id = w.id AND x.outcome = 'Returned') AS returned_n, b.project_ref, r.step AS returned_by, r.reason AS return_reason "
                + "FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id JOIN bpa.worker k ON k.id = t.worker_id "
                + "JOIN bpa.workpack w ON w.id = t.workpack_id JOIN bpa.activity a ON a.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
                + "LEFT JOIN bpa.hours_submission hs ON hs.id = l.hours_submission_id LEFT JOIN bpa.yard y ON y.work_location = k.work_location "
                + "LEFT JOIN LATERAL (SELECT max(x.decided_at) AS decided_at FROM bpa.hours_decision x WHERE x.hours_submission_id = hs.id "
                + "AND x.step = CASE hs.stage WHEN 'ProductionSupervisor' THEN 'Timekeeper' WHEN 'Ppc' THEN 'ProductionSupervisor' END) d ON true "
                + "LEFT JOIN LATERAL (SELECT x.step, x.reason FROM bpa.hours_decision x WHERE x.hours_submission_id = hs.id AND x.decision = 'Returned' ORDER BY x.decided_at DESC LIMIT 1) r ON l.status = 'Returned' "
                + "WHERE l.status <> 'Rejected' AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects) ORDER BY l.work_date, w.workpack_number, l.phase, l.id",
                new MapSqlParameterSource("projects", projects).addValue("from", from).addValue("to", to),
                (rs, i) -> new SheetRow(rs.getString("id"), rs.getString("workpack_number"), rs.getObject("work_date", LocalDate.class), rs.getBigDecimal("hours"), rs.getString("phase"),
                        rs.getString("status"), rs.getString("stage"), rs.getString("supervisor_name"),
                        rs.getTimestamp("entered") == null ? null : rs.getTimestamp("entered").toInstant(), rs.getInt("returned_n"), rs.getString("project_ref"), rs.getString("returned_by"), rs.getString("return_reason")));
    }

    /**
     * BPA-118: the Yard Supervisors of a leadership-only user: only those of a yard where a Worker has a time sheet in one of the user's projects (any date), so the list does not name people of yards
     * the user has no project in (ASSUMPTION, Build Lead decision 7 Dec 2026; other personas keep {@link #yardSupervisors()}).
     */
    List<String> yardSupervisors(List<String> projects) {
        return jdbc.queryForList("SELECT DISTINCT y.supervisor_name FROM bpa.yard y WHERE EXISTS (SELECT 1 FROM bpa.worker k JOIN bpa.digital_timesheet t ON t.worker_id = k.id "
                + "WHERE k.work_location = y.work_location AND t.project_ref IN (:projects)) ORDER BY y.supervisor_name", new MapSqlParameterSource("projects", projects), String.class);
    }

    /** Every Yard Supervisor, whether or not one of their Workers has a line in the range, so the filter can pick one with no sheet (the contract). */
    List<String> yardSupervisors() {
        return jdbc.getJdbcTemplate().queryForList("SELECT DISTINCT supervisor_name FROM bpa.yard ORDER BY supervisor_name", String.class);
    }
}
