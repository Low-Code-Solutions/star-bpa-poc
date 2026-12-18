package com.lcs.star.bpa.dashboard;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * SQL aggregates of the three dashboard reads (BPA-140). Every query is scoped by {@code project_ref IN (:projects)} through activity and WBS; callers return before calling with no
 * project. Nothing is written. Figures are read as stored: earned hours are never recomputed here.
 */
@Repository
class DashboardRepository {

    /** Work Pack to project: activity, then WBS. */
    private static final String SCOPE = " JOIN bpa.activity a ON a.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref ";

    record Wait(int count, Instant oldest) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    DashboardRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static MapSqlParameterSource params(List<String> projects) {
        return new MapSqlParameterSource("projects", projects);
    }

    private static Instant instant(java.sql.ResultSet rs, String column) throws java.sql.SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }

    /** Work Packs by status (all statuses present in scope). */
    Map<String, Integer> workPacksByStatus(List<String> projects) {
        Map<String, Integer> result = new LinkedHashMap<>();
        jdbc.query("SELECT w.status, count(*) AS n FROM bpa.workpack w" + SCOPE + "WHERE b.project_ref IN (:projects) GROUP BY w.status", params(projects),
                rs -> {
                    result.put(rs.getString("status"), rs.getInt("n"));
                });
        return result;
    }

    /** Time sheets with a Submitted line at the stage, dated in the range; the oldest wait starts at the submission (first stage) or the previous step's decision. */
    Map<String, Wait> timeSheetsByStage(List<String> projects, LocalDate from, LocalDate to) {
        Map<String, Wait> result = new LinkedHashMap<>();
        jdbc.query("SELECT hs.stage, count(DISTINCT t.id) AS n, min(coalesce(d.decided_at, hs.submitted_at)) AS entered "
                + "FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id JOIN bpa.hours_submission hs ON hs.id = l.hours_submission_id "
                + "JOIN bpa.workpack w ON w.id = t.workpack_id" + SCOPE
                + "LEFT JOIN LATERAL (SELECT max(x.decided_at) AS decided_at FROM bpa.hours_decision x WHERE x.hours_submission_id = hs.id "
                + "AND x.step = CASE hs.stage WHEN 'ProductionSupervisor' THEN 'Timekeeper' WHEN 'Ppc' THEN 'ProductionSupervisor' END) d ON true "
                + "WHERE l.status = 'Submitted' AND hs.stage IN ('Timekeeper', 'ProductionSupervisor', 'Ppc') AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects) "
                + "GROUP BY hs.stage", params(projects).addValue("from", from).addValue("to", to), rs -> {
                    result.put(rs.getString("stage"), new Wait(rs.getInt("n"), instant(rs, "entered")));
                });
        return result;
    }

    /** Released Work Packs waiting for the Worker assignment file; the wait starts when the Work Pack was last changed. */
    Wait awaitingFile(List<String> projects) {
        return wait("SELECT count(*) AS n, min(w.updated_at) AS entered FROM bpa.workpack w" + SCOPE
                + "WHERE w.status = 'Released' AND w.assignment_state = 'AwaitingFile' AND b.project_ref IN (:projects)", params(projects));
    }

    /** Released Work Packs with no schedule (ASSUMPTION); the wait starts at the sign-off. */
    Wait releasedNotScheduled(List<String> projects) {
        return wait("SELECT count(*) AS n, min(coalesce((SELECT max(s.signed_off_at) FROM bpa.release_signoff s WHERE s.workpack_id = w.id), w.updated_at)) AS entered "
                + "FROM bpa.workpack w" + SCOPE + "WHERE w.status = 'Released' AND NOT EXISTS (SELECT 1 FROM bpa.workpack_schedule k WHERE k.workpack_id = w.id) "
                + "AND b.project_ref IN (:projects)", params(projects));
    }

    /** Weeks at the Project Manager: cut off or reopened. Not project-scoped (a week covers every project). */
    Wait weeksWaiting() {
        return wait("SELECT count(*) AS n, min(cut_off_at) AS entered FROM bpa.progress_period WHERE status IN ('CutOff', 'Reopened')", new MapSqlParameterSource());
    }

    /**
     * BPA-118: the same weeks, for a leadership-only user: only a week that holds progress (a Work Pack's or an activity's) of the user's projects. A week itself has no project, so without this the
     * count would also tell leadership about weeks that only concern projects it has not been given (ASSUMPTION, Build Lead decision 7 Dec 2026; other personas keep {@link #weeksWaiting()}).
     */
    Wait weeksWaiting(List<String> projects) {
        return wait("SELECT count(*) AS n, min(p.cut_off_at) AS entered FROM bpa.progress_period p WHERE p.status IN ('CutOff', 'Reopened') AND ("
                + "EXISTS (SELECT 1 FROM bpa.workpack_progress g JOIN bpa.workpack w ON w.id = g.workpack_id" + SCOPE + "WHERE g.progress_period_id = p.id AND b.project_ref IN (:projects)) "
                + "OR EXISTS (SELECT 1 FROM bpa.activity_progress g JOIN bpa.activity a ON a.activity_ref = g.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
                + "WHERE g.progress_period_id = p.id AND b.project_ref IN (:projects)))", params(projects));
    }

    private Wait wait(String sql, MapSqlParameterSource p) {
        return jdbc.query(sql, p, rs -> {
            rs.next();
            return new Wait(rs.getInt("n"), instant(rs, "entered"));
        });
    }

    /** Draft Work Packs whose drawing's latest revision is not IFC or As-Built (ASSUMPTION: those two are the approved statuses). */
    int draftsWithUnapprovedDrawing(List<String> projects) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM bpa.workpack w" + SCOPE + "WHERE w.status = 'Draft' AND b.project_ref IN (:projects) AND coalesce((SELECT r.status FROM bpa.drawing_revision r "
                + "WHERE r.drawing_ref = w.drawing_ref ORDER BY r.registered_at DESC LIMIT 1), 'none') NOT IN ('IFC', 'As-Built')", params(projects), Integer.class);
        return n == null ? 0 : n;
    }

    /** Of these Epic 1 process instance keys, the ones that belong to a Work Pack of the projects (no per-task call to Camunda: the key is our own column). */
    java.util.Set<Long> workPackInstancesInScope(java.util.Collection<Long> keys, List<String> projects) {
        if (keys.isEmpty()) {
            return java.util.Set.of();
        }
        return new java.util.HashSet<>(jdbc.queryForList("SELECT w.process_instance_key FROM bpa.workpack w" + SCOPE + "WHERE w.process_instance_key IN (:keys) AND b.project_ref IN (:projects)",
                params(projects).addValue("keys", keys), Long.class));
    }

    /** The last Locked week ending on or before the date. */
    Optional<LocalDate> lastLockedWeek(LocalDate to) {
        LocalDate d = jdbc.queryForObject("SELECT max(week_ending) FROM bpa.progress_period WHERE status = 'Locked' AND week_ending <= :to", new MapSqlParameterSource("to", to), LocalDate.class);
        return Optional.ofNullable(d);
    }

    /** Count and Σ phase man-hours of the Work Packs Released, In Progress or Completed. */
    record Estimate(int workpacks, BigDecimal hours) {
    }

    Estimate estimate(List<String> projects) {
        return jdbc.query("SELECT count(*) AS n, coalesce(sum((SELECT sum(p.manhours) FROM bpa.workpack_phase p WHERE p.workpack_id = w.id)), 0) AS h FROM bpa.workpack w" + SCOPE
                + "WHERE w.status IN ('Released', 'In Progress', 'Completed') AND b.project_ref IN (:projects)", params(projects), rs -> {
                    rs.next();
                    return new Estimate(rs.getInt("n"), rs.getBigDecimal("h"));
                });
    }

    /** Σ approved hours of lines dated in the range. */
    BigDecimal actual(List<String> projects, LocalDate from, LocalDate to) {
        return jdbc.queryForObject("SELECT coalesce(sum(l.hours), 0) FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id "
                + "JOIN bpa.workpack w ON w.id = t.workpack_id" + SCOPE + "WHERE l.status = 'Approved' AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects)",
                params(projects).addValue("from", from).addValue("to", to), BigDecimal.class);
    }

    /** Σ stored earned man-hours of the activities of the projects, in one week; null when there is none. */
    BigDecimal earned(List<String> projects, LocalDate weekEnding) {
        return jdbc.queryForObject("SELECT sum(ap.earned_manhours) FROM bpa.activity_progress ap JOIN bpa.progress_period pp ON pp.id = ap.progress_period_id "
                + "JOIN bpa.activity a ON a.activity_ref = ap.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE pp.week_ending = :week AND b.project_ref IN (:projects)",
                params(projects).addValue("week", weekEnding), BigDecimal.class);
    }

    /** Σ planned hours of the weeks ending on or before the date; null when there is no row. */
    BigDecimal plan(List<String> projects, LocalDate to) {
        return jdbc.queryForObject("SELECT sum(pw.planned_hours) FROM bpa.activity_plan_week pw JOIN bpa.activity a ON a.activity_ref = pw.activity_ref "
                + "JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE pw.week_ending <= :to AND b.project_ref IN (:projects)", params(projects).addValue("to", to), BigDecimal.class);
    }

    /** Estimated hours by phase. */
    Map<String, BigDecimal> estimatedByPhase(List<String> projects) {
        Map<String, BigDecimal> result = new LinkedHashMap<>();
        jdbc.query("SELECT p.phase, sum(p.manhours) AS h FROM bpa.workpack_phase p JOIN bpa.workpack w ON w.id = p.workpack_id" + SCOPE
                + "WHERE w.status IN ('Released', 'In Progress', 'Completed') AND b.project_ref IN (:projects) GROUP BY p.phase", params(projects), rs -> {
                    result.put(rs.getString("phase"), rs.getBigDecimal("h"));
                });
        return result;
    }

    /** Approved hours by the line's phase in the range. */
    Map<String, BigDecimal> actualByPhase(List<String> projects, LocalDate from, LocalDate to) {
        Map<String, BigDecimal> result = new LinkedHashMap<>();
        jdbc.query("SELECT l.phase, sum(l.hours) AS h FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id "
                + "JOIN bpa.workpack w ON w.id = t.workpack_id" + SCOPE + "WHERE l.status = 'Approved' AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects) GROUP BY l.phase",
                params(projects).addValue("from", from).addValue("to", to), rs -> {
                    result.put(rs.getString("phase"), rs.getBigDecimal("h"));
                });
        return result;
    }

    /**
     * BPA-148 (ASSUMPTION): earned hours by phase at a Locked week = Σ approved percentage / 100 x the Work Pack's man-hours of the phase. The percentage is the Work Pack's latest row at or before
     * that week: a Completed Work Pack has no row in the weeks after it reached its percentage, and keeps it (Ahsan, 17 Dec 2026).
     */
    Map<String, BigDecimal> earnedByPhase(List<String> projects, LocalDate weekEnding) {
        Map<String, BigDecimal> result = new LinkedHashMap<>();
        jdbc.query("SELECT p.phase, sum(coalesce(wp.approved_pct, 0) / 100 * p.manhours) AS h FROM bpa.workpack_phase p JOIN bpa.workpack w ON w.id = p.workpack_id" + SCOPE
                + "JOIN bpa.workpack_progress wp ON wp.id = (SELECT x.id FROM bpa.workpack_progress x JOIN bpa.progress_period xp ON xp.id = x.progress_period_id "
                + "WHERE x.workpack_id = w.id AND xp.week_ending <= :week ORDER BY xp.week_ending DESC LIMIT 1) "
                + "WHERE w.status IN ('Released', 'In Progress', 'Completed') AND b.project_ref IN (:projects) GROUP BY p.phase", params(projects).addValue("week", weekEnding), rs -> {
                    result.put(rs.getString("phase"), rs.getBigDecimal("h"));
                });
        return result;
    }

    /** BPA-148: the Work Packs that have a phase, by phase and status (every status). Value order: draft, released, in progress, completed. */
    Map<String, int[]> workPacksByPhaseAndStatus(List<String> projects) {
        Map<String, int[]> result = new LinkedHashMap<>();
        jdbc.query("SELECT p.phase, w.status, count(DISTINCT w.id) AS n FROM bpa.workpack_phase p JOIN bpa.workpack w ON w.id = p.workpack_id" + SCOPE + "WHERE b.project_ref IN (:projects) GROUP BY p.phase, w.status", params(projects), rs -> {
            int[] counts = result.computeIfAbsent(rs.getString("phase"), k -> new int[4]);
            switch (rs.getString("status")) {
                case "Draft" -> counts[0] = rs.getInt("n");
                case "Released" -> counts[1] = rs.getInt("n");
                case "In Progress" -> counts[2] = rs.getInt("n");
                case "Completed" -> counts[3] = rs.getInt("n");
                default -> { }
            }
        });
        return result;
    }

    record PhaseItem(String number, String project, String status, BigDecimal hours) {
    }

    /** BPA-148: the Work Packs that have a phase, by phase: number, project, status and the phase's own man-hours (every status). */
    Map<String, List<PhaseItem>> workPacksByPhase(List<String> projects) {
        Map<String, List<PhaseItem>> result = new LinkedHashMap<>();
        jdbc.query("SELECT p.phase, w.workpack_number, b.project_ref, w.status, p.manhours FROM bpa.workpack_phase p JOIN bpa.workpack w ON w.id = p.workpack_id" + SCOPE
                + "WHERE b.project_ref IN (:projects) ORDER BY w.workpack_number", params(projects), rs -> {
            result.computeIfAbsent(rs.getString("phase"), k -> new java.util.ArrayList<>())
                    .add(new PhaseItem(rs.getString("workpack_number"), rs.getString("project_ref"), rs.getString("status"), rs.getBigDecimal("manhours")));
        });
        return result;
    }

    /** BPA-148: which of these week endings are Locked. */
    java.util.Set<LocalDate> lockedWeeks(LocalDate from, LocalDate to) {
        return new java.util.HashSet<>(jdbc.queryForList("SELECT week_ending FROM bpa.progress_period WHERE status = 'Locked' AND week_ending BETWEEN :from AND :to",
                new MapSqlParameterSource("from", from).addValue("to", to), LocalDate.class));
    }

    /** Average of (approved - previous) percentage points of the In Progress Work Packs that have a row in the week; null when none. */
    BigDecimal gainedPoints(List<String> projects, LocalDate weekEnding) {
        return jdbc.queryForObject("SELECT avg(wp.approved_pct - wp.previous_pct) FROM bpa.workpack_progress wp JOIN bpa.progress_period pp ON pp.id = wp.progress_period_id "
                + "JOIN bpa.workpack w ON w.id = wp.workpack_id" + SCOPE + "WHERE pp.week_ending = :week AND w.status = 'In Progress' AND wp.approved_pct IS NOT NULL AND b.project_ref IN (:projects)",
                params(projects).addValue("week", weekEnding), BigDecimal.class);
    }

    /** One row per Work Pack Released, In Progress or Completed: phases in order, estimate, approved hours in the range, approved percentage of the week. */
    record WorkPackRow(String number, String project, String phases, BigDecimal estimated, BigDecimal actual, BigDecimal approvedPct, String status, LocalDate plannedStart, LocalDate plannedEnd) {
    }

    /** Each row's percentage is the Work Pack's latest one at or before the Locked week (a Completed Work Pack has no row in later weeks, BPA-148). */
    List<WorkPackRow> workPackRows(List<String> projects, LocalDate from, LocalDate to, LocalDate weekEnding) {
        return jdbc.query("SELECT w.workpack_number, b.project_ref, "
                + "coalesce((SELECT string_agg(p.phase, ',' ORDER BY CASE p.phase WHEN 'Engineering' THEN 1 WHEN 'Cutting' THEN 2 WHEN 'Welding' THEN 3 ELSE 4 END) FROM bpa.workpack_phase p WHERE p.workpack_id = w.id), '') AS phases, "
                + "coalesce((SELECT sum(p.manhours) FROM bpa.workpack_phase p WHERE p.workpack_id = w.id), 0) AS estimated, "
                + "coalesce((SELECT sum(l.hours) FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id WHERE t.workpack_id = w.id AND l.status = 'Approved' "
                + "AND l.work_date BETWEEN :from AND :to), 0) AS actual, "
                + "(SELECT wp.approved_pct FROM bpa.workpack_progress wp JOIN bpa.progress_period pp ON pp.id = wp.progress_period_id WHERE wp.workpack_id = w.id AND pp.week_ending <= :week ORDER BY pp.week_ending DESC LIMIT 1) AS pct, w.status, "
                + "(SELECT k.planned_start_date FROM bpa.workpack_schedule k WHERE k.workpack_id = w.id) AS planned_start, (SELECT k.planned_end_date FROM bpa.workpack_schedule k WHERE k.workpack_id = w.id) AS planned_end "
                + "FROM bpa.workpack w" + SCOPE + "WHERE w.status IN ('Released', 'In Progress', 'Completed') AND b.project_ref IN (:projects) ORDER BY w.workpack_number",
                params(projects).addValue("from", from).addValue("to", to).addValue("week", weekEnding),
                (rs, i) -> new WorkPackRow(rs.getString("workpack_number"), rs.getString("project_ref"), rs.getString("phases"), rs.getBigDecimal("estimated"), rs.getBigDecimal("actual"),
                        rs.getBigDecimal("pct"), rs.getString("status"), rs.getObject("planned_start", LocalDate.class), rs.getObject("planned_end", LocalDate.class)));
    }

    // --- BPA-118 checkpoint 4: facts for the leadership widgets (additive fields; no threshold here, the portal holds them) -------------------------------------

    /** Work Packs by project and status, for every status. */
    Map<String, Map<String, Integer>> workPacksByProjectAndStatus(List<String> projects) {
        Map<String, Map<String, Integer>> result = new LinkedHashMap<>();
        jdbc.query("SELECT b.project_ref, w.status, count(*) AS n FROM bpa.workpack w" + SCOPE + "WHERE b.project_ref IN (:projects) GROUP BY b.project_ref, w.status", params(projects), rs -> {
            result.computeIfAbsent(rs.getString("project_ref"), k -> new LinkedHashMap<>()).put(rs.getString("status"), rs.getInt("n"));
        });
        return result;
    }

    record DraftWorkPack(java.util.UUID id, String number, java.math.BigDecimal hours) {
    }

    /** The Draft Work Packs of the projects (id and number, for the release check's own two queries and the Draft cards). */
    List<DraftWorkPack> draftWorkPacks(List<String> projects) {
        return jdbc.query("SELECT w.id, w.workpack_number, coalesce((SELECT sum(p.manhours) FROM bpa.workpack_phase p WHERE p.workpack_id = w.id), 0) AS hours FROM bpa.workpack w" + SCOPE
                + "WHERE w.status = 'Draft' AND b.project_ref IN (:projects) ORDER BY w.workpack_number", params(projects),
                (rs, i) -> new DraftWorkPack(rs.getObject("id", java.util.UUID.class), rs.getString("workpack_number"), rs.getBigDecimal("hours")));
    }

    /** Retraction requests with no decision yet, for Work Packs of the projects. */
    int retractionsWaiting(List<String> projects) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM bpa.progress_retraction r JOIN bpa.workpack_progress g ON g.id = r.workpack_progress_id JOIN bpa.workpack w ON w.id = g.workpack_id" + SCOPE
                + "WHERE r.decision IS NULL AND b.project_ref IN (:projects)", params(projects), Integer.class);
        return n == null ? 0 : n;
    }

    record Retraction(String workpackNumber, String projectRef, java.math.BigDecimal previousPct, java.math.BigDecimal reportedPct) {
    }

    /** BPA-148: the retraction requests with no decision yet, one row each (the rows retractionsWaiting counts), by Work Pack number. */
    List<Retraction> retractions(List<String> projects) {
        return jdbc.query("SELECT w.workpack_number, b.project_ref, g.previous_pct, g.reported_pct FROM bpa.progress_retraction r JOIN bpa.workpack_progress g ON g.id = r.workpack_progress_id JOIN bpa.workpack w ON w.id = g.workpack_id" + SCOPE
                + "WHERE r.decision IS NULL AND b.project_ref IN (:projects) ORDER BY w.workpack_number", params(projects),
                (rs, i) -> new Retraction(rs.getString("workpack_number"), rs.getString("project_ref"), rs.getBigDecimal("previous_pct"), rs.getBigDecimal("reported_pct")));
    }

    record NotRead(String workpackNumber, String projectRef, String outcome) {
    }

    /** BPA-148: the rows fmsRowsNotRead counts, one row each. */
    List<NotRead> fmsRowsNotReadList(List<String> projects) {
        return jdbc.query("SELECT r.workpack_number, b.project_ref, r.outcome FROM bpa.completion_report_row r JOIN bpa.workpack w ON w.workpack_number = r.workpack_number" + SCOPE
                + "WHERE r.outcome <> 'Read' AND b.project_ref IN (:projects) ORDER BY b.project_ref, r.workpack_number", params(projects),
                (rs, i) -> new NotRead(rs.getString("workpack_number"), rs.getString("project_ref"), rs.getString("outcome")));
    }

    /** Rows of FMS completion reports whose outcome is not Read, for Work Packs of the projects (a row naming no Work Pack of theirs is not counted). */
    int fmsRowsNotRead(List<String> projects) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM bpa.completion_report_row r JOIN bpa.workpack w ON w.workpack_number = r.workpack_number" + SCOPE
                + "WHERE r.outcome <> 'Read' AND b.project_ref IN (:projects)", params(projects), Integer.class);
        return n == null ? 0 : n;
    }

    record Reopened(LocalDate weekEnding, String by, Instant at, String reason) {
    }

    /** Reopened weeks that hold progress of the projects, oldest first. */
    List<Reopened> reopenedWeeks(List<String> projects) {
        return jdbc.query("SELECT p.week_ending, p.reopened_by, p.reopened_at, p.reopen_reason FROM bpa.progress_period p WHERE p.status = 'Reopened' AND " + PROGRESS_OF_PROJECTS + " ORDER BY p.week_ending",
                params(projects), (rs, i) -> new Reopened(rs.getObject("week_ending", LocalDate.class), rs.getString("reopened_by"), instant(rs, "reopened_at"), rs.getString("reopen_reason")));
    }

    /** A week that holds progress (a Work Pack's or an activity's) of the projects. */
    private static final String PROGRESS_OF_PROJECTS = "(EXISTS (SELECT 1 FROM bpa.workpack_progress g JOIN bpa.workpack w ON w.id = g.workpack_id" + SCOPE
            + "WHERE g.progress_period_id = p.id AND b.project_ref IN (:projects)) "
            + "OR EXISTS (SELECT 1 FROM bpa.activity_progress g JOIN bpa.activity a ON a.activity_ref = g.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
            + "WHERE g.progress_period_id = p.id AND b.project_ref IN (:projects)))";

    record CbsLine(String code, BigDecimal budget, BigDecimal actual, BigDecimal earned) {
    }

    /** One line per CBS code of the projects' activities with a forecast: forecast, frozen approved man-hours, and stored earned man-hours at the week (zero when there is no week). */
    List<CbsLine> cbsLines(List<String> projects, LocalDate lockedWeek) {
        return jdbc.query("SELECT f.cbs_code_ref, f.current_forecast_mh, "
                + "coalesce((SELECT sum(s.approved_manhours) FROM bpa.cbs_manhour_snapshot s JOIN bpa.activity a ON a.activity_ref = s.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
                + "WHERE s.cbs_code_ref = f.cbs_code_ref AND b.project_ref IN (:projects)), 0) AS actual, "
                + "coalesce((SELECT sum(ap.earned_manhours) FROM bpa.activity_progress ap JOIN bpa.progress_period pp ON pp.id = ap.progress_period_id JOIN bpa.cbs_activity ca ON ca.activity_ref = ap.activity_ref "
                + "JOIN bpa.activity a ON a.activity_ref = ap.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE ca.cbs_code_ref = f.cbs_code_ref AND pp.week_ending = :week AND b.project_ref IN (:projects)), 0) AS earned "
                + "FROM bpa.cbs_forecast f WHERE f.current_forecast_mh IS NOT NULL AND EXISTS (SELECT 1 FROM bpa.cbs_activity ca JOIN bpa.activity a ON a.activity_ref = ca.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
                + "WHERE ca.cbs_code_ref = f.cbs_code_ref AND b.project_ref IN (:projects)) ORDER BY f.cbs_code_ref", params(projects).addValue("week", lockedWeek),
                (rs, i) -> new CbsLine(rs.getString("cbs_code_ref"), rs.getBigDecimal("current_forecast_mh"), rs.getBigDecimal("actual"), rs.getBigDecimal("earned")));
    }

    /** What waits at each group, by project: group, project and count. Same sources as the role cards of the work read, grouped by project. */
    record OpenTask(String project, String group, int count) {
    }

    List<OpenTask> openTasks(List<String> projects, LocalDate from, LocalDate to) {
        List<OpenTask> out = new java.util.ArrayList<>();
        MapSqlParameterSource p = params(projects).addValue("from", from).addValue("to", to);
        jdbc.query("SELECT b.project_ref, count(*) AS n FROM bpa.workpack w" + SCOPE + "WHERE w.status = 'Released' AND w.assignment_state = 'AwaitingFile' AND b.project_ref IN (:projects) GROUP BY b.project_ref", p,
                rs -> {
                    out.add(new OpenTask(rs.getString("project_ref"), "production-team", rs.getInt("n")));
                });
        jdbc.query("SELECT b.project_ref, count(*) AS n FROM bpa.workpack w" + SCOPE + "WHERE w.status = 'Released' AND NOT EXISTS (SELECT 1 FROM bpa.workpack_schedule k WHERE k.workpack_id = w.id) "
                + "AND b.project_ref IN (:projects) GROUP BY b.project_ref", p, rs -> {
                    out.add(new OpenTask(rs.getString("project_ref"), "production-planner", rs.getInt("n")));
                });
        jdbc.query("SELECT b.project_ref, hs.stage, count(DISTINCT t.id) AS n FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id "
                + "JOIN bpa.hours_submission hs ON hs.id = l.hours_submission_id JOIN bpa.workpack w ON w.id = t.workpack_id" + SCOPE
                + "WHERE l.status = 'Submitted' AND hs.stage IN ('Timekeeper', 'ProductionSupervisor', 'Ppc') AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects) GROUP BY b.project_ref, hs.stage", p, rs -> {
                    String group = switch (rs.getString("stage")) {
                        case "Timekeeper" -> "timekeeper";
                        case "ProductionSupervisor" -> "production-supervisor";
                        default -> "ppc-team";
                    };
                    out.add(new OpenTask(rs.getString("project_ref"), group, rs.getInt("n")));
                });
        jdbc.query("SELECT j.project_ref, count(*) AS n FROM bpa.progress_period p CROSS JOIN LATERAL (SELECT DISTINCT b.project_ref FROM bpa.workpack_progress g JOIN bpa.workpack w ON w.id = g.workpack_id" + SCOPE
                + "WHERE g.progress_period_id = p.id AND b.project_ref IN (:projects) UNION SELECT b.project_ref FROM bpa.activity_progress g JOIN bpa.activity a ON a.activity_ref = g.activity_ref "
                + "JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE g.progress_period_id = p.id AND b.project_ref IN (:projects)) j WHERE p.status IN ('CutOff', 'Reopened') GROUP BY j.project_ref", p, rs -> {
                    out.add(new OpenTask(rs.getString("project_ref"), "project-manager", rs.getInt("n")));
                });
        return out;
    }

    /** One open task: project, group, the card's task name, the Work Pack (null for a week at the Project Manager) and the instant the wait started (null when none is stored). */
    record TaskRow(String project, String group, String task, String workpack, Instant entered) {
    }

    /**
     * BPA-118 review fix: the tasks behind {@link #openTasks}, one row each, from the same sources and with the same waits as the cards. A week at the Project Manager is one row per project
     * it holds progress of (as openTasks counts it), with no Work Pack.
     */
    List<TaskRow> taskRows(List<String> projects, LocalDate from, LocalDate to) {
        List<TaskRow> out = new java.util.ArrayList<>();
        MapSqlParameterSource p = params(projects).addValue("from", from).addValue("to", to);
        jdbc.query("SELECT b.project_ref, w.workpack_number, w.updated_at AS entered FROM bpa.workpack w" + SCOPE
                + "WHERE w.status = 'Released' AND w.assignment_state = 'AwaitingFile' AND b.project_ref IN (:projects)", p,
                rs -> {
                    out.add(new TaskRow(rs.getString("project_ref"), "production-team", "Submit Worker assignment", rs.getString("workpack_number"), instant(rs, "entered")));
                });
        jdbc.query("SELECT b.project_ref, w.workpack_number, coalesce((SELECT max(s.signed_off_at) FROM bpa.release_signoff s WHERE s.workpack_id = w.id), w.updated_at) AS entered "
                + "FROM bpa.workpack w" + SCOPE + "WHERE w.status = 'Released' AND NOT EXISTS (SELECT 1 FROM bpa.workpack_schedule k WHERE k.workpack_id = w.id) AND b.project_ref IN (:projects)", p,
                rs -> {
                    out.add(new TaskRow(rs.getString("project_ref"), "production-planner", "Schedule Work Pack", rs.getString("workpack_number"), instant(rs, "entered")));
                });
        jdbc.query("SELECT b.project_ref, w.workpack_number, hs.stage, min(coalesce(d.decided_at, hs.submitted_at)) AS entered "
                + "FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id JOIN bpa.hours_submission hs ON hs.id = l.hours_submission_id "
                + "JOIN bpa.workpack w ON w.id = t.workpack_id" + SCOPE
                + "LEFT JOIN LATERAL (SELECT max(x.decided_at) AS decided_at FROM bpa.hours_decision x WHERE x.hours_submission_id = hs.id "
                + "AND x.step = CASE hs.stage WHEN 'ProductionSupervisor' THEN 'Timekeeper' WHEN 'Ppc' THEN 'ProductionSupervisor' END) d ON true "
                + "WHERE l.status = 'Submitted' AND hs.stage IN ('Timekeeper', 'ProductionSupervisor', 'Ppc') AND l.work_date BETWEEN :from AND :to AND b.project_ref IN (:projects) "
                + "GROUP BY t.id, b.project_ref, w.workpack_number, hs.stage", p, rs -> {
                    String stage = rs.getString("stage");
                    String group = "Timekeeper".equals(stage) ? "timekeeper" : "ProductionSupervisor".equals(stage) ? "production-supervisor" : "ppc-team";
                    String task = "Timekeeper".equals(stage) ? "Validate hours" : "ProductionSupervisor".equals(stage) ? "Approve hours" : "Final approval of hours";
                    out.add(new TaskRow(rs.getString("project_ref"), group, task, rs.getString("workpack_number"), instant(rs, "entered")));
                });
        jdbc.query("SELECT j.project_ref, p.cut_off_at AS entered FROM bpa.progress_period p CROSS JOIN LATERAL (SELECT DISTINCT b.project_ref FROM bpa.workpack_progress g JOIN bpa.workpack w ON w.id = g.workpack_id" + SCOPE
                + "WHERE g.progress_period_id = p.id AND b.project_ref IN (:projects) UNION SELECT b.project_ref FROM bpa.activity_progress g JOIN bpa.activity a ON a.activity_ref = g.activity_ref "
                + "JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE g.progress_period_id = p.id AND b.project_ref IN (:projects)) j WHERE p.status IN ('CutOff', 'Reopened')", p, rs -> {
                    out.add(new TaskRow(rs.getString("project_ref"), "project-manager", "Approve the week's progress", null, instant(rs, "entered")));
                });
        return out;
    }

    /** The Work Pack number and project of each of these Epic 1 process instance keys that belong to a Work Pack of the projects (for the two Camunda cards). */
    Map<Long, String[]> workPacksOfInstances(java.util.Collection<Long> keys, List<String> projects) {
        Map<Long, String[]> out = new LinkedHashMap<>();
        if (keys.isEmpty()) {
            return out;
        }
        jdbc.query("SELECT w.process_instance_key, w.workpack_number, b.project_ref FROM bpa.workpack w" + SCOPE + "WHERE w.process_instance_key IN (:keys) AND b.project_ref IN (:projects)",
                params(projects).addValue("keys", keys), rs -> {
                    out.put(rs.getLong("process_instance_key"), new String[] {rs.getString("workpack_number"), rs.getString("project_ref")});
                });
        return out;
    }

    // --- BPA-118 checkpoint 2: the project reads of BPA-143 ----------------------------------------------------------------------------------

    /** What project_info and the first activity (by activity_ref) say about a project; the strings are stored text. */
    record Identity(String name, String stage, String health, String facilityType, String crpoNo, String yardConstruction) {
    }

    /** Identity by project reference, in the order given. A project with no project_info row is named by its reference with "Not set" (ASSUMPTION); the facility copy may be null. */
    Map<String, Identity> projectIdentities(List<String> projects) {
        Map<String, String[]> info = new LinkedHashMap<>();
        jdbc.query("SELECT project_ref, name, stage, health, yard_construction FROM bpa.project_info WHERE project_ref IN (:projects)", params(projects), rs -> {
            info.put(rs.getString("project_ref"), new String[] {rs.getString("name"), rs.getString("stage"), rs.getString("health"), rs.getString("yard_construction")});
        });
        Map<String, String[]> facility = new LinkedHashMap<>();
        jdbc.query("SELECT DISTINCT ON (b.project_ref) b.project_ref, a.fac_type, a.fac_crpo FROM bpa.activity a JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
                + "WHERE b.project_ref IN (:projects) ORDER BY b.project_ref, a.activity_ref", params(projects), rs -> {
                    facility.put(rs.getString("project_ref"), new String[] {rs.getString("fac_type"), rs.getString("fac_crpo")});
                });
        Map<String, Identity> result = new LinkedHashMap<>();
        for (String p : projects) {
            String[] i = info.get(p);
            String[] f = facility.get(p);
            result.put(p, new Identity(i == null ? p : i[0], i == null ? "Not set" : i[1], i == null ? "Not set" : i[2], f == null ? null : f[0], f == null ? null : f[1], i == null ? null : i[3]));
        }
        return result;
    }

    /** The projects with at least one Work Pack In Progress (the contract's live rule, ASSUMPTION of BPA-138). */
    java.util.Set<String> liveProjects(List<String> projects) {
        return new java.util.HashSet<>(jdbc.queryForList("SELECT DISTINCT b.project_ref FROM bpa.workpack w" + SCOPE + "WHERE w.status = 'In Progress' AND b.project_ref IN (:projects)",
                params(projects), String.class));
    }
}
