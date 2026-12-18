package com.lcs.star.bpa.dashboard;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * SQL of the three Worker reads (BPA-141): the Workers with hours in a range, one Worker's hours and lines, leave. Everything about hours is scoped by {@code project_ref IN (:projects)}
 * through workpack, activity and WBS (the same join as {@link DashboardRepository}); callers return before calling with no project. Nothing is written.
 */
@Repository
class DashboardWorkerRepository {

    private static final String SCOPE = " JOIN bpa.activity a ON a.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref ";
    private static final String LINES = " FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id JOIN bpa.workpack w ON w.id = t.workpack_id" + SCOPE;

    /** A Worker with hours in the range: the Workers list row, and the source of every Manpower figure. */
    record WorkerRow(String badgeNo, String name, String role, boolean agency, int workpacks, BigDecimal hours, boolean onLeave, String department, String yardSupervisor) {
    }

    record Worker(UUID id, String badgeNo, String name, String role, boolean agency, String department, String yardSupervisor) {
    }

    record HoursRow(String workpackNumber, String projectRef, String phase, BigDecimal approved, BigDecimal inApproval) {
    }

    record LineRow(String id, LocalDate workDate, String workpackNumber, String phase, BigDecimal hours, String status, String stage) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    DashboardWorkerRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Workers with a non-Rejected line dated in the range, in the projects; on leave = a leave row overlaps the range (the last selected day counts). */
    List<WorkerRow> workersWithHours(List<String> projects, LocalDate from, LocalDate to) {
        return jdbc.query("SELECT k.employee_ref, k.name, k.role, k.agency_flag, k.department_ref, y.supervisor_name, count(DISTINCT t.workpack_id) AS wps, sum(l.hours) AS hrs, "
                + "EXISTS (SELECT 1 FROM bpa.worker_leave v WHERE v.worker_id = k.id AND v.leave_from <= :to AND v.leave_to >= :from) AS on_leave"
                + LINES.replace("JOIN bpa.workpack w", "JOIN bpa.worker k ON k.id = t.worker_id LEFT JOIN bpa.yard y ON y.work_location = k.work_location JOIN bpa.workpack w")
                + "WHERE l.status <> 'Rejected' AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects) GROUP BY k.id, y.supervisor_name ORDER BY k.employee_ref",
                new MapSqlParameterSource("projects", projects).addValue("from", from).addValue("to", to),
                (rs, i) -> new WorkerRow(rs.getString("employee_ref"), rs.getString("name"), rs.getString("role"), rs.getBoolean("agency_flag"), rs.getInt("wps"), rs.getBigDecimal("hrs"),
                        rs.getBoolean("on_leave"), rs.getString("department_ref"), rs.getString("supervisor_name")));
    }

    /** BPA-148: per Worker, the project and the Work Pack and phase where the Worker has the most hours in the range (ASSUMPTION), for the Manpower People table. Value: {project, "WP-n · Phase"}. */
    java.util.Map<String, String[]> topWorkPacks(List<String> projects, LocalDate from, LocalDate to) {
        java.util.Map<String, String[]> out = new java.util.HashMap<>();
        jdbc.query("SELECT DISTINCT ON (employee_ref) employee_ref, workpack_number, phase, project_ref FROM (SELECT k.employee_ref, w.workpack_number, l.phase, b.project_ref, sum(l.hours) AS h"
                + LINES.replace("JOIN bpa.workpack w", "JOIN bpa.worker k ON k.id = t.worker_id JOIN bpa.workpack w")
                + "WHERE l.status <> 'Rejected' AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects) GROUP BY k.employee_ref, w.workpack_number, l.phase, b.project_ref) x "
                + "ORDER BY employee_ref, h DESC, workpack_number, phase",
                new MapSqlParameterSource("projects", projects).addValue("from", from).addValue("to", to),
                rs -> {
                    out.put(rs.getString("employee_ref"), new String[] {rs.getString("project_ref"), rs.getString("workpack_number") + " · " + rs.getString("phase")});
                });
        return out;
    }

    /** BPA-148 (ASSUMPTION): a crew of one yard supervisor on one project. */
    record Crew(String supervisor, String projectRef, int crew, int directHire, int rental, int withHours, BigDecimal approvedHours, int onLeaveNextWeek) {
    }

    /**
     * The crews of the projects: the Workers assigned to their Released and In Progress Work Packs, by the supervisor of the Worker's yard and the project; with how many of them have hours (a non-Rejected
     * line in the range), their Approved hours in the range, and how many are on approved leave in next week.
     */
    List<Crew> crews(List<String> projects, LocalDate from, LocalDate to, LocalDate nextFrom, LocalDate nextTo) {
        java.util.Map<String, Object[]> hours = new java.util.HashMap<>();
        jdbc.query("SELECT y.supervisor_name, b.project_ref, count(DISTINCT t.worker_id) AS with_hours, coalesce(sum(l.hours) FILTER (WHERE l.status = 'Approved'), 0) AS approved"
                + LINES.replace("JOIN bpa.workpack w", "JOIN bpa.worker k ON k.id = t.worker_id JOIN bpa.yard y ON y.work_location = k.work_location JOIN bpa.workpack w")
                + "WHERE l.status <> 'Rejected' AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects) GROUP BY y.supervisor_name, b.project_ref",
                new MapSqlParameterSource("projects", projects).addValue("from", from).addValue("to", to),
                rs -> {
                    hours.put(rs.getString("supervisor_name") + "|" + rs.getString("project_ref"), new Object[] {rs.getInt("with_hours"), rs.getBigDecimal("approved")});
                });
        return jdbc.query("SELECT y.supervisor_name, b.project_ref, count(DISTINCT k.id) AS crew, count(DISTINCT k.id) FILTER (WHERE NOT k.agency_flag) AS dh, count(DISTINCT k.id) FILTER (WHERE k.agency_flag) AS rt, "
                + "count(DISTINCT k.id) FILTER (WHERE EXISTS (SELECT 1 FROM bpa.worker_leave v WHERE v.worker_id = k.id AND v.leave_from <= :nextTo AND v.leave_to >= :nextFrom)) AS on_leave "
                + "FROM bpa.worker_assignment wa JOIN bpa.workpack w ON w.id = wa.workpack_id" + SCOPE + "JOIN bpa.worker k ON k.id = wa.worker_id JOIN bpa.yard y ON y.work_location = k.work_location "
                + "WHERE w.status IN ('Released', 'In Progress') AND b.project_ref IN (:projects) GROUP BY y.supervisor_name, b.project_ref ORDER BY y.supervisor_name, b.project_ref",
                new MapSqlParameterSource("projects", projects).addValue("nextFrom", nextFrom).addValue("nextTo", nextTo), (rs, i) -> {
                    Object[] h = hours.getOrDefault(rs.getString("supervisor_name") + "|" + rs.getString("project_ref"), new Object[] {0, BigDecimal.ZERO});
                    return new Crew(rs.getString("supervisor_name"), rs.getString("project_ref"), rs.getInt("crew"), rs.getInt("dh"), rs.getInt("rt"), (Integer) h[0], (BigDecimal) h[1], rs.getInt("on_leave"));
                });
    }

    /** BPA-118: a crew member of the projects (ASSUMPTION): a Worker assigned to a Released or In Progress Work Pack; on leave when approved leave overlaps the week. */
    record CrewMember(String role, boolean onLeave) {
    }

    List<CrewMember> crew(List<String> projects, LocalDate from, LocalDate to) {
        return jdbc.query("SELECT k.role, EXISTS (SELECT 1 FROM bpa.worker_leave v WHERE v.worker_id = k.id AND v.leave_from <= :to AND v.leave_to >= :from) AS on_leave FROM bpa.worker k "
                + "WHERE k.id IN (SELECT wa.worker_id FROM bpa.worker_assignment wa JOIN bpa.workpack w ON w.id = wa.workpack_id" + SCOPE
                + "WHERE w.status IN ('Released', 'In Progress') AND b.project_ref IN (:projects)) ORDER BY k.employee_ref",
                new MapSqlParameterSource("projects", projects).addValue("from", from).addValue("to", to), (rs, i) -> new CrewMember(rs.getString("role"), rs.getBoolean("on_leave")));
    }

    Optional<Worker> worker(String badgeNo) {
        return jdbc.query("SELECT k.id, k.employee_ref, k.name, k.role, k.agency_flag, k.department_ref, y.supervisor_name FROM bpa.worker k LEFT JOIN bpa.yard y ON y.work_location = k.work_location WHERE k.employee_ref = :ref", new MapSqlParameterSource("ref", badgeNo),
                (rs, i) -> new Worker(rs.getObject("id", UUID.class), rs.getString("employee_ref"), rs.getString("name"), rs.getString("role"), rs.getBoolean("agency_flag"),
                        rs.getString("department_ref"), rs.getString("supervisor_name"))).stream().findFirst();
    }

    /** True when the Worker has a line of any status in the projects (the contract's rule for the 403 of the detail). */
    boolean hasLineIn(UUID workerId, List<String> projects) {
        Boolean found = jdbc.queryForObject("SELECT EXISTS (SELECT 1" + LINES + "WHERE t.worker_id = :id AND b.project_ref IN (:projects))",
                new MapSqlParameterSource("id", workerId).addValue("projects", projects), Boolean.class);
        return Boolean.TRUE.equals(found);
    }

    /** Approved hours and hours in approval (Submitted at the Timekeeper, Production Supervisor or PPC Team stage), by Work Pack and phase. */
    List<HoursRow> hoursByWorkPackAndPhase(UUID workerId, List<String> projects) {
        return jdbc.query("SELECT w.workpack_number, b.project_ref, l.phase, "
                + "coalesce(sum(CASE WHEN l.status = 'Approved' THEN l.hours END), 0) AS approved, coalesce(sum(CASE WHEN l.status = 'Submitted' THEN l.hours END), 0) AS in_approval"
                + LINES + "LEFT JOIN bpa.hours_submission hs ON hs.id = l.hours_submission_id WHERE t.worker_id = :id AND b.project_ref IN (:projects) "
                + "AND (l.status = 'Approved' OR (l.status = 'Submitted' AND hs.stage IN ('Timekeeper', 'ProductionSupervisor', 'Ppc'))) "
                + "GROUP BY w.workpack_number, b.project_ref, l.phase ORDER BY w.workpack_number, l.phase", new MapSqlParameterSource("id", workerId).addValue("projects", projects),
                (rs, i) -> new HoursRow(rs.getString("workpack_number"), rs.getString("project_ref"), rs.getString("phase"), rs.getBigDecimal("approved"), rs.getBigDecimal("in_approval")));
    }

    /** The Worker's lines in the projects, any date; Rejected lines are left out (the contract's status list has no Rejected, ASSUMPTION of BPA-141). */
    List<LineRow> lines(UUID workerId, List<String> projects) {
        return jdbc.query("SELECT l.id, l.work_date, w.workpack_number, l.phase, l.hours, l.status, hs.stage" + LINES
                + "LEFT JOIN bpa.hours_submission hs ON hs.id = l.hours_submission_id WHERE t.worker_id = :id AND b.project_ref IN (:projects) AND l.status <> 'Rejected' "
                + "ORDER BY l.work_date, w.workpack_number, l.phase", new MapSqlParameterSource("id", workerId).addValue("projects", projects),
                (rs, i) -> new LineRow(rs.getString("id"), rs.getObject("work_date", LocalDate.class), rs.getString("workpack_number"), rs.getString("phase"), rs.getBigDecimal("hours"),
                        rs.getString("status"), rs.getString("stage")));
    }

    boolean onLeaveOn(UUID workerId, LocalDate day) {
        Boolean found = jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM bpa.worker_leave WHERE worker_id = :id AND leave_from <= :day AND leave_to >= :day)",
                new MapSqlParameterSource("id", workerId).addValue("day", day), Boolean.class);
        return Boolean.TRUE.equals(found);
    }
}
