package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import java.net.http.HttpResponse;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-118 checkpoint 7 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-118.md, section 13; decision of the Build Lead, 8 Dec 2026, without the Product Owner's approval): the nine lists of the project page,
 * for one project, scoped to the user's projects. Today is 2026-11-19 06:00 UTC (a Thursday). PRJ-139 holds the figures; PRJ-142 (not the user's) holds rows that must never show.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class LeadershipProjectDetailApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String BASE = "/api/v1/me/dashboard/";
    static final String RANGE = "?from=2026-11-01&to=2026-11-19";

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

    @DynamicPropertySource
    static void camunda(DynamicPropertyRegistry registry) {
        IntegrationApp.background();
        registry.add("camunda.client.rest-address", IntegrationCamunda::restUrl);
        registry.add("camunda.client.grpc-address", IntegrationCamunda::grpcUrl);
        registry.add("bpa.camunda.rest-url", IntegrationCamunda::restUrl);
        registry.add("camunda.client.auth.password", () -> IntegrationApp.servicePassword);
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AssignmentFileApiTest.TestClock clock;

    private AssignmentFlow flow;
    private DashboardFixture f;

    @BeforeEach
    void background() {
        clock.set(TODAY);
        f = new DashboardFixture(jdbc);
        f.reset();
        f.resetWorkers();
        f.resetYards();
        jdbc.update("TRUNCATE bpa.worker_assignment, bpa.assignment_file CASCADE");
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc);
        flow = new AssignmentFlow(port, jdbc);
        jdbc.update("DELETE FROM bpa.project_info");
        jdbc.update("INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by) VALUES ('PRJ-139', 'Synthetic Module Package A', 'In Progress', 'On track', 'test', 'test')");
        jdbc.update("INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by) VALUES ('PRJ-140', 'Synthetic Module Package B', 'Planned', 'Not started', 'test', 'test')");
    }

    private JsonNode page(String project) {
        HttpResponse<String> response = flow.loggedInAs("leadership").get(BASE + "projects/" + project);
        assertThat(response.statusCode()).as(project + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    private void assign(String number, String worker) {
        jdbc.update("INSERT INTO bpa.assignment_file (file_name, sha256, uploaded_by, received_at, created_by, updated_by) SELECT 'synthetic.xlsx', 'x', 'production-team', now(), 'test', 'test' "
                + "WHERE NOT EXISTS (SELECT 1 FROM bpa.assignment_file)");
        jdbc.update("INSERT INTO bpa.worker_assignment (workpack_id, worker_id, estimated_hours, assignment_file_id, created_by, updated_by) "
                + "SELECT w.id, k.id, 40, (SELECT id FROM bpa.assignment_file LIMIT 1), 'test', 'test' FROM bpa.workpack w, bpa.worker k WHERE w.workpack_number = ? AND k.employee_ref = ?", number, worker);
    }

    /** A live PRJ-139: one In Progress Work Pack on A-2201 (100 h), week 12 Nov Locked with 40 earned hours against a plan of 30. */
    private void liveProject() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.period("2026-11-12", "Locked");
        f.activityProgress("A-2201", "2026-11-12", 40.0, 40.0);
        f.progress("WP-910006", "2026-11-12", 40.0, 0.0);
        f.planWeek("A-2201", "2026-11-12", 30);
    }

    private static JsonNode byKey(JsonNode array, String key, String value) {
        for (JsonNode n : array) {
            if (value.equals(n.path(key).asText())) {
                return n;
            }
        }
        return null;
    }

    @Test
    void BPA118_theProjectPageListsItsFacilitiesAndActivities() {
        liveProject();

        JsonNode p = page("PRJ-139");

        JsonNode activity = byKey(p.path("activities"), "activity", "A-2201");
        assertThat(activity.path("workpacks").asInt()).isEqualTo(1);
        assertThat(activity.path("estimatedHours").asDouble()).isEqualTo(100.0);
        assertThat(activity.path("earnedPct").asDouble()).isEqualTo(40.0);
        assertThat(activity.path("planPct").asDouble()).isEqualTo(30.0);
        assertThat(activity.path("deltaHours").asDouble()).isEqualTo(10.0);
        String facility = jdbc.queryForObject("SELECT fac_name FROM bpa.activity WHERE activity_ref = 'A-2201'", String.class);
        JsonNode row = byKey(p.path("facilities"), "name", facility);
        assertThat(row.path("estimatedHours").asDouble()).isGreaterThanOrEqualTo(100.0);
        assertThat(row.path("workpacks").asInt()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void BPA118_aWorkPackRowCarriesItsCrew() {
        liveProject();
        assign("WP-910006", "E1021");
        assign("WP-910006", "E1201");

        JsonNode wp = byKey(page("PRJ-139").path("workpacks"), "workpackNumber", "WP-910006");

        assertThat(wp.path("status").asText()).isEqualTo("In Progress");
        assertThat(wp.path("workers").asInt()).isEqualTo(2);
        assertThat(wp.path("earnedHours").asDouble()).isEqualTo(40.0);
        assertThat(wp.path("crew")).hasSize(2);
        JsonNode first = byKey(wp.path("crew"), "badgeNo", "E1021");
        assertThat(first.path("estimatedHours").asDouble()).isEqualTo(40.0);
        assertThat(first.path("position").asText()).isEqualTo(jdbc.queryForObject("SELECT role FROM bpa.worker WHERE employee_ref = 'E1021'", String.class));
        assertThat(wp.path("dateToComplete").asText()).isEqualTo("2026-12-20");
    }

    @Test
    void BPA118_hoursByWeekAndWorkersCountTheLinesOfTheProject() {
        liveProject();
        assign("WP-910006", "E1021");
        f.line("WP-910006", "E1021", "2026-11-17", "Cutting", 8, "Approved", Instant.parse("2026-11-17T12:00:00Z"));
        f.line("WP-910006", "E1021", "2026-11-18", "Cutting", 6, "Draft", null);

        JsonNode p = page("PRJ-139");

        JsonNode week = byKey(p.path("hoursByWeek"), "week", "Week 47");
        assertThat(week.path("approved").asDouble()).isEqualTo(8.0);
        assertThat(week.path("draft").asDouble()).isEqualTo(6.0);
        JsonNode worker = byKey(p.path("workers"), "badgeNo", "E1021");
        assertThat(worker.path("hours").asDouble()).isEqualTo(8.0);
        assertThat(worker.path("workpackPhase").asText()).contains("Cutting");
        assertThat(worker.path("employeeType").asText()).isIn("Direct Hire", "Rental");
    }

    @Test
    void BPA118_materialsCarryTheDrawingAndItsStatus() {
        liveProject();

        JsonNode row = byKey(page("PRJ-139").path("materials"), "workpackNumber", "WP-910006");

        assertThat(row.path("drawing").asText()).isEqualTo("DWG-118");
        assertThat(row.path("drawingStatus").asText()).isNotBlank();
        assertThat(row.has("revisionNotice")).as("no source says what an open notice is (plan Q4): absent").isFalse();
    }

    @Test
    void BPA118_weeklyProgressAndHistoryFollowTheWeeksOfTheProject() {
        liveProject();

        JsonNode p = page("PRJ-139");

        JsonNode week = byKey(p.path("weeklyProgress"), "week", "Week 46");
        assertThat(week.path("cutOff").asText()).isEqualTo("2026-11-12");
        assertThat(week.path("earnedCumulative").asDouble()).isEqualTo(40.0);
        assertThat(week.path("earnedPct").asDouble()).isEqualTo(40.0);
        assertThat(week.path("planPct").asDouble()).isEqualTo(30.0);
        assertThat(week.path("status").asText()).isEqualTo("Locked");
        assertThat(byKey(p.path("history"), "week", "Week 46").path("event").asText()).contains("locked");
    }

    @Test
    void BPA118_cbsLinesGiveTheForecastAndTheVarianceOfTheProjectsActivities() {
        liveProject();

        JsonNode line = byKey(page("PRJ-139").path("cbs"), "cbs", "CBS-139-PIP-01");

        assertThat(line.path("activity").asText()).as("one row per code, naming the project's activities").isEqualTo("A-2201, A-2301");
        assertThat(line.path("forecastHours").asDouble()).isEqualTo(1000.0);
        assertThat(line.path("earnedHours").asDouble()).isEqualTo(40.0);
        double budget = jdbc.queryForObject("SELECT sum(budgeted_units) FROM bpa.activity WHERE activity_ref IN ('A-2201', 'A-2301')", Double.class);
        assertThat(line.path("budgetHours").asDouble()).isEqualTo(budget);
        assertThat(line.path("varianceHours").asDouble()).isEqualTo(1000.0 - budget);
    }

    @Test
    void BPA118_theProjectPageNeverShowsAnotherProjectsRows() {
        liveProject();
        otherProject();
        // PRJ-142 shares the CBS code and one Worker with PRJ-139, and has its own line, plan, progress, schedule and assignment
        jdbc.update("INSERT INTO bpa.cbs_activity (activity_ref, cbs_code_ref, created_by, updated_by) VALUES ('A-2401', 'CBS-139-PIP-01', 'test', 'test') ON CONFLICT DO NOTHING");
        f.workpack("WP-910099", "A-2401", "In Progress", "Assigned");
        f.phase("WP-910099", "Welding", 500);
        assign("WP-910006", "E1021");
        assign("WP-910099", "E1021"); // the same Worker on both projects
        assign("WP-910099", "E1201"); // a Worker of PRJ-142 only
        f.line("WP-910006", "E1021", "2026-11-17", "Cutting", 8, "Approved", Instant.parse("2026-11-17T12:00:00Z"));
        f.line("WP-910099", "E1021", "2026-11-17", "Welding", 5, "Approved", Instant.parse("2026-11-17T12:00:00Z"));
        f.planWeek("A-2401", "2026-11-12", 70);
        f.activityProgress("A-2401", "2026-11-12", 10.0, 60.0);
        f.progress("WP-910099", "2026-11-12", 10.0, 0.0);

        JsonNode p = page("PRJ-139");

        for (String list : new String[] {"activities", "workpacks", "materials", "workers", "hoursByWeek", "weeklyProgress", "history", "cbs", "facilities"}) {
            assertThat(p.path(list).toString()).as(list).doesNotContain("WP-910099").doesNotContain("A-2401").doesNotContain("E1201");
        }
        JsonNode shared = byKey(p.path("workers"), "badgeNo", "E1021");
        assertThat(shared.path("hours").asDouble()).as("only the 8 h on PRJ-139").isEqualTo(8.0);
        assertThat(shared.path("workpackPhase").asText()).as("only the phases of PRJ-139's Work Pack").isEqualTo("Cutting");
        assertThat(byKey(p.path("workpacks"), "workpackNumber", "WP-910006").path("crew")).hasSize(1);
        assertThat(byKey(p.path("hoursByWeek"), "week", "Week 47").path("approved").asDouble()).isEqualTo(8.0);
        JsonNode cbs = byKey(p.path("cbs"), "cbs", "CBS-139-PIP-01");
        assertThat(cbs.path("earnedHours").asDouble()).as("A-2401's 60 earned hours are PRJ-142's").isEqualTo(40.0);
        assertThat(cbs.path("activity").asText()).isEqualTo("A-2201, A-2301");
        assertThat(byKey(p.path("weeklyProgress"), "week", "Week 46").path("planPct").asDouble()).isEqualTo(30.0);
        assertThat(flow.loggedInAs("leadership").get(BASE + "projects/PRJ-142").statusCode()).isEqualTo(403);
    }

    @Test
    void BPA118_aProjectThatIsNotLiveHasNoLists() {
        JsonNode p = page("PRJ-140"); // nothing In Progress on it

        assertThat(p.path("live").asBoolean()).isFalse();
        for (String list : new String[] {"facilities", "activities", "workpacks", "hoursByWeek", "workers", "materials", "weeklyProgress", "cbs", "history"}) {
            assertThat(p.has(list)).as(list).isFalse();
        }
    }

    /** PRJ-142 and its activity A-2401: a project that is not the user's. */
    private void otherProject() {
        jdbc.update("INSERT INTO bpa.project_job_code (project_ref, job_code_ref, created_by, updated_by) VALUES ('PRJ-142', 'JC-142', 'test', 'test') ON CONFLICT (project_ref) DO NOTHING");
        jdbc.update("INSERT INTO bpa.wbs (wbs_ref, project_ref, created_by, updated_by) VALUES ('15001', 'PRJ-142', 'test', 'test') ON CONFLICT (wbs_ref) DO NOTHING");
        jdbc.update("INSERT INTO bpa.activity (activity_ref, activity_name, wbs_ref, fac_crpo, fac_type, fac_name, discipline, baseline_start, baseline_end, budgeted_units, created_by, updated_by) "
                + "VALUES ('A-2401', 'Synthetic piping skid K-01', '15001', '142', 'Skid', 'K-01', 'Piping', DATE '2027-02-01', DATE '2027-03-15', 600, 'test', 'test') ON CONFLICT (activity_ref) DO NOTHING");
    }
}
