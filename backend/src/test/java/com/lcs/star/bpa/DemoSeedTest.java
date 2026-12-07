package com.lcs.star.bpa;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-139 (S1 of BPA-138; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-139.md): V10 (project_info, activity_plan_week, yard) and the demo seed
 * {@code db/demo/R__seed_reference_data_demo_dashboard.sql}, which only the profiles local and showcase load. Flyway alone, no application, as Bpa48MigrationTest does:
 * the demo location is added here by hand, which is exactly what the two profiles do. The Work Pack numbers are WP-900001 to WP-900032, outside the live sequence.
 */
@Testcontainers
class DemoSeedTest {

    private static final String SEED = "db/demo/R__seed_reference_data_demo_dashboard.sql";
    /** The demo Work Packs with their project (WP-9xxxxx: outside the live sequence, which stops at 999999 and starts at 1). */
    private static final String DEMO_WP_PROJECT = "FROM bpa.workpack w JOIN bpa.activity a ON a.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref "
            + "WHERE w.workpack_number LIKE 'WP-9%'";

    // one container per test: the idempotency and the "no demo" tests need their own database
    @Container
    final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

    private DataSource dataSource() {
        return new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
    }

    private JdbcTemplate migrateWithDemo() {
        Flyway.configure().dataSource(dataSource()).schemas("bpa").locations("classpath:db/migration", "classpath:db/demo").load().migrate();
        return new JdbcTemplate(dataSource());
    }

    private static Map<String, Integer> byKey(JdbcTemplate jdbc, String sql) {
        Map<String, Integer> result = new java.util.TreeMap<>();
        jdbc.query(sql, rs -> {
            result.put(rs.getString(1), rs.getInt(2));
        });
        return result;
    }

    @Test
    void BPA139_demoSeedFillsTheDashboardTables() {
        JdbcTemplate jdbc = migrateWithDemo();

        assertThat(byKey(jdbc, "SELECT b.project_ref, count(*) " + DEMO_WP_PROJECT + " GROUP BY b.project_ref")).as("Work Packs per project")
                .containsExactly(Map.entry("PRJ-139", 22), Map.entry("PRJ-140", 10));
        assertThat(byKey(jdbc, "SELECT b.project_ref || ' ' || w.status, count(*) " + DEMO_WP_PROJECT + " GROUP BY 1")).as("all four statuses in each project")
                .containsExactly(Map.entry("PRJ-139 Completed", 3), Map.entry("PRJ-139 Draft", 4), Map.entry("PRJ-139 In Progress", 10), Map.entry("PRJ-139 Released", 5),
                        Map.entry("PRJ-140 Completed", 1), Map.entry("PRJ-140 Draft", 2), Map.entry("PRJ-140 In Progress", 5), Map.entry("PRJ-140 Released", 2));
        assertThat(jdbc.queryForObject("SELECT min(workpack_number) || ' ' || max(workpack_number) FROM bpa.workpack WHERE workpack_number LIKE 'WP-9%'", String.class))
                .isEqualTo("WP-900001 WP-900032");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.workpack w WHERE w.activity_ref IN ('A-2299', 'A-2301')", Integer.class))
                .as("never on the activity with no plan data or on the end-to-end demo's activity").isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.workpack w WHERE w.workpack_number LIKE 'WP-9%' AND NOT EXISTS (SELECT 1 FROM bpa.workpack_phase p WHERE p.workpack_id = w.id)",
                Integer.class)).as("every Work Pack has phases").isZero();
        assertThat(byKey(jdbc, "SELECT coalesce(assignment_state, 'none'), count(*) FROM bpa.workpack WHERE workpack_number LIKE 'WP-9%' AND status = 'Released' GROUP BY 1")).as(
                "Released Work Packs: waiting for the file, or assigned").containsKeys("AwaitingFile", "Assigned");
        assertThat(jdbc.queryForObject("SELECT count(DISTINCT wa.worker_id) FROM bpa.worker_assignment wa JOIN bpa.workpack w ON w.id = wa.workpack_id WHERE w.workpack_number LIKE 'WP-9%'",
                Integer.class)).as("the 12 seeded Workers and the 10 of the leadership seed (BPA-118, E3001 to E3010) are assigned across them").isEqualTo(22);

        Integer lines = jdbc.queryForObject("SELECT count(*) FROM bpa.digital_timesheet_line", Integer.class);
        assertThat(lines).as("about 300 time sheet lines").isBetween(280, 340);
        assertThat(jdbc.queryForList("SELECT DISTINCT status FROM bpa.digital_timesheet_line", String.class)).as("every line status")
                .containsExactlyInAnyOrder("Draft", "Submitted", "Approved", "Returned", "Rejected");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.digital_timesheet_line WHERE (status = 'Draft') <> (hours_submission_id IS NULL)", Integer.class))
                .as("a line is in a submission exactly when it is not a Draft").isZero();
        assertThat(jdbc.queryForObject("SELECT min(work_date) || ' ' || max(work_date) FROM bpa.digital_timesheet_line", String.class)).isEqualTo("2026-10-26 2026-11-19");
        // QA review: the live daily rule (app.daily-hours-limit 16, HourLineChecks) counts one Worker's hours over all Work Packs, Rejected and Returned lines excluded: the seed must respect it
        assertThat(jdbc.queryForList("SELECT k.employee_ref || ' ' || l.work_date || ' ' || sum(l.hours) FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet t ON t.id = l.digital_timesheet_id "
                + "JOIN bpa.worker k ON k.id = t.worker_id WHERE l.status NOT IN ('Rejected', 'Returned') GROUP BY k.employee_ref, l.work_date HAVING sum(l.hours) > 16", String.class))
                .as("Worker-days over the 16 h daily limit").isEmpty();
        assertThat(jdbc.queryForList("SELECT DISTINCT stage || '/' || coalesce(outcome, '-') FROM bpa.hours_submission", String.class))
                .as("a submission at every stage and every outcome").containsExactlyInAnyOrder("Timekeeper/-", "ProductionSupervisor/-", "Ppc/-", "Closed/Approved", "Closed/Returned", "Closed/Rejected");
        assertThat(byKey(jdbc, "SELECT week_ending::text || ' ' || status, 1 FROM bpa.progress_period")).as("weeks 44 to 46 Locked, week 47 open")
                .containsExactly(Map.entry("2026-10-29 Locked", 1), Map.entry("2026-11-05 Locked", 1), Map.entry("2026-11-12 Locked", 1), Map.entry("2026-11-19 CutOff", 1));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.worker_leave", Integer.class)).as("more leave than the one reference row").isGreaterThanOrEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.worker WHERE agency_flag", Integer.class)).as("a few agency Workers").isGreaterThanOrEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.cbs_forecast", Integer.class)).isGreaterThan(1);
        // QA review: the month lock job (MonthLockService) writes the snapshot together with its hours_month_lock row; a seeded snapshot could collide with it, so none is seeded
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.cbs_manhour_snapshot", Integer.class)).as("no snapshot: the nightly month lock owns it").isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.hours_month_lock", Integer.class)).isZero();

        // the three new tables
        assertThat(byKey(jdbc, "SELECT project_ref || ' ' || stage, 1 FROM bpa.project_info")).containsExactly(Map.entry("PRJ-139 In Progress", 1), Map.entry("PRJ-140 In Progress", 1),
                Map.entry("PRJ-142 Planned", 1));
        assertThat(jdbc.queryForObject("SELECT count(*) " + DEMO_WP_PROJECT.replace("WHERE", "WHERE b.project_ref = 'PRJ-142' AND"), Integer.class)).as("the not-live project has no Work Pack").isZero();
        assertThat(jdbc.queryForList("SELECT work_location FROM bpa.yard ORDER BY 1", String.class)).containsExactly("Yard A", "Yard B");
        assertThat(jdbc.queryForObject("SELECT count(DISTINCT activity_ref) FROM bpa.activity_plan_week", Integer.class)).as("plan hours for the 11 activities").isEqualTo(11);
        assertThat(SorComments.tablesWithoutComment(jdbc)).as("S17: every table carries an SOR comment").isEmpty();

        // activity_progress follows the EarnedManhoursService formula (counted Work Packs: Released, In Progress, Completed; this week's % else the last Locked week's else 0)
        List<String> mismatches = jdbc.queryForList("""
                WITH wp AS (
                    SELECT w.id, w.activity_ref, coalesce((SELECT sum(p.manhours) FROM bpa.workpack_phase p WHERE p.workpack_id = w.id), 0) AS weight
                    FROM bpa.workpack w WHERE w.workpack_number LIKE 'WP-9%' AND w.status IN ('Released', 'In Progress', 'Completed')),
                pct AS (
                    SELECT pp.id AS period_id, wp.activity_ref, wp.weight,
                           coalesce(cur.approved_pct,
                                    (SELECT l.approved_pct FROM bpa.workpack_progress l JOIN bpa.progress_period lp ON lp.id = l.progress_period_id
                                      WHERE l.workpack_id = wp.id AND lp.status = 'Locked' AND lp.week_ending < pp.week_ending AND l.approved_pct IS NOT NULL
                                      ORDER BY lp.week_ending DESC LIMIT 1), 0) AS pct
                    FROM bpa.progress_period pp CROSS JOIN wp
                    LEFT JOIN bpa.workpack_progress cur ON cur.workpack_id = wp.id AND cur.progress_period_id = pp.id),
                expected AS (
                    SELECT p.period_id, p.activity_ref,
                           CASE WHEN sum(p.weight) = 0 THEN 0.00 ELSE round(sum(p.pct * p.weight) / sum(p.weight), 2) END AS actual_pct,
                           CASE WHEN a.budgeted_units IS NULL THEN NULL WHEN sum(p.weight) = 0 THEN 0.00
                                ELSE round(sum(p.pct * p.weight) * a.budgeted_units / (sum(p.weight) * 100), 2) END AS earned
                    FROM pct p JOIN bpa.activity a ON a.activity_ref = p.activity_ref GROUP BY p.period_id, p.activity_ref, a.budgeted_units)
                SELECT 'missing or different: ' || e.activity_ref || ' ' || e.period_id FROM expected e
                  LEFT JOIN bpa.activity_progress s ON s.activity_ref = e.activity_ref AND s.progress_period_id = e.period_id
                 WHERE s.id IS NULL OR s.actual_pct <> e.actual_pct OR s.earned_manhours IS DISTINCT FROM e.earned
                """, String.class);
        assertThat(mismatches).as("activity_progress rows that do not follow the formula").isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.activity_progress", Integer.class)).isGreaterThan(0);
    }

    /** BPA-118 checkpoint 4: the leadership demo seed (Build Lead decision of 7 Dec 2026): the prototype's positions, leave inside next week, reservations; run twice it changes nothing. */
    @Test
    void BPA118_leadershipDemoSeedGivesNextWeekACrewByPrototypePosition() throws Exception {
        JdbcTemplate jdbc = migrateWithDemo();

        assertThat(jdbc.queryForList("SELECT DISTINCT role FROM bpa.worker WHERE employee_ref LIKE 'E30%' ORDER BY 1", String.class))
                .containsExactly("Blaster", "Electrician", "Fitter", "Grinder", "Painter", "Pipe Fitter", "Welder");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.worker WHERE employee_ref LIKE 'E30%' AND name NOT LIKE 'Worker E30%'", Integer.class)).as("no name that looks like a person").isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.worker_leave v JOIN bpa.worker k ON k.id = v.worker_id WHERE k.employee_ref LIKE 'E30%' AND v.leave_from >= DATE '2026-11-20' AND v.leave_to <= DATE '2026-11-26'",
                Integer.class)).as("approved leave inside next week of the demo clock").isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.workpack w WHERE w.workpack_number IN ('WP-900001', 'WP-900004') AND w.status = 'Draft' AND NOT EXISTS (SELECT 1 FROM bpa.workpack_material m "
                + "WHERE m.workpack_id = w.id AND NOT EXISTS (SELECT 1 FROM bpa.material_reservation r WHERE r.drawing_ref = w.drawing_ref AND r.material_ref = m.material_ref))", Integer.class))
                .as("two Draft Work Packs have all their materials reserved").isEqualTo(2);
        String before = jdbc.queryForObject("SELECT (SELECT count(*) FROM bpa.worker) || '/' || (SELECT count(*) FROM bpa.worker_assignment) || '/' || (SELECT count(*) FROM bpa.material_reservation) || '/' || (SELECT count(*) FROM bpa.worker_leave) "
                + "|| '/' || (SELECT count(*) FROM bpa.digital_timesheet)", String.class);
        String seed;
        try (var in = new ClassPathResource("db/demo/R__seed_reference_data_demo_leadership.sql").getInputStream()) {
            seed = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        jdbc.execute(seed);
        jdbc.execute(seed);
        assertThat(jdbc.queryForObject("SELECT (SELECT count(*) FROM bpa.worker) || '/' || (SELECT count(*) FROM bpa.worker_assignment) || '/' || (SELECT count(*) FROM bpa.material_reservation) || '/' || (SELECT count(*) FROM bpa.worker_leave) "
                + "|| '/' || (SELECT count(*) FROM bpa.digital_timesheet)", String.class)).as("run again, no row is added").isEqualTo(before);
    }

    @Test
    void BPA139_demoSeedIsIdempotent() throws Exception {
        JdbcTemplate jdbc = migrateWithDemo();
        List<String> tables = jdbc.queryForList("SELECT table_name FROM information_schema.tables WHERE table_schema = 'bpa' AND table_type = 'BASE TABLE' AND table_name <> 'flyway_schema_history' "
                + "ORDER BY 1", String.class);
        String snapshot = "SELECT " + String.join(" || '/' || ", tables.stream().map(t -> "(SELECT count(*) FROM bpa." + t + ")").toList());
        String before = jdbc.queryForObject(snapshot, String.class);
        String checksum = "SELECT coalesce(sum(planned_hours), 0) || '/' || (SELECT coalesce(sum(hours), 0) FROM bpa.digital_timesheet_line) || '/' || "
                + "(SELECT coalesce(sum(earned_manhours), 0) FROM bpa.activity_progress)  FROM bpa.activity_plan_week";
        String valuesBefore = jdbc.queryForObject(checksum, String.class);
        String seed;
        try (var in = new ClassPathResource(SEED).getInputStream()) {
            seed = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }

        jdbc.execute(seed); // what Flyway runs again when the file's checksum changes, on a database that already holds these rows
        jdbc.execute(seed);

        assertThat(jdbc.queryForObject(snapshot, String.class)).as("no table gained or lost a row").isEqualTo(before);
        assertThat(jdbc.queryForObject(checksum, String.class)).as("no value changed").isEqualTo(valuesBefore);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.workpack WHERE workpack_number LIKE 'WP-9%'", Integer.class)).isEqualTo(32);
    }

    /** Guard (passes before the code): Flyway's default location, the one every other profile uses, has no demo Work Pack. */
    @Test
    void BPA139_theDefaultMigrationHasNoDemoWorkPack() {
        Flyway.configure().dataSource(dataSource()).schemas("bpa").load().migrate();

        assertThat(new JdbcTemplate(dataSource()).queryForObject("SELECT count(*) FROM bpa.workpack", Integer.class)).as("no Work Pack at all on a fresh database").isZero();
    }

    @Test
    void BPA139_v10TablesCarryTheirSorAndKeys() {
        JdbcTemplate jdbc = migrateWithDemo();

        assertThat(jdbc.queryForObject("SELECT obj_description('bpa.project_info'::regclass, 'pg_class')", String.class)).isEqualTo("D365 F&O Project Management");
        assertThat(jdbc.queryForObject("SELECT obj_description('bpa.activity_plan_week'::regclass, 'pg_class')", String.class)).isEqualTo("P6 via D365 PMS");
        assertThat(jdbc.queryForObject("SELECT obj_description('bpa.yard'::regclass, 'pg_class')", String.class)).isEqualTo("myPeople");
        assertThatThrownBy(() -> jdbc.update("INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by) VALUES ('PRJ-139', 'x', 'x', 'x', 't', 't')"))
                .as("one row per project").hasMessageContaining("project_info");
        assertThatThrownBy(() -> jdbc.update("INSERT INTO bpa.activity_plan_week (activity_ref, week_ending, planned_hours, created_by, updated_by) VALUES ('A-2201', DATE '2027-01-07', -1, 't', 't')"))
                .as("no negative plan hours").hasMessageContaining("activity_plan_week");
        assertThatThrownBy(() -> jdbc.update("INSERT INTO bpa.yard (work_location, supervisor_employee_ref, supervisor_name, created_by, updated_by) VALUES ('Yard A', 'E9', 'x', 't', 't')"))
                .as("one supervisor per yard").hasMessageContaining("yard");
    }
}
