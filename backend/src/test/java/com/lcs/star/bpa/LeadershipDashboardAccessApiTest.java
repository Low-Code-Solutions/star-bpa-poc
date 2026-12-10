package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.lcs.star.bpa.api.TestBrowser;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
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
 * BPA-118 checkpoint 1 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-118.md, section 5 "CP1 Access"; decision of Ahsan, Build Lead, 7 Dec 2026, without the Product Owner's
 * approval): the leadership persona reads the six persona dashboard reads under {@code /api/v1/me/dashboard/} (work, man-hours, manpower, time-sheets, work-pack-hours, workers and the Worker
 * page), scoped to its projects, and nothing else. Today is 2026-11-19 06:00 UTC; the range is 13 to 19 Nov 2026. Rows are written by {@link DashboardFixture}.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class LeadershipDashboardAccessApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String BASE = "/api/v1/me/dashboard/";
    static final String RANGE = "from=2026-11-13&to=2026-11-19";
    static final List<String> SIX = List.of("work", "man-hours", "manpower", "time-sheets", "work-pack-hours", "workers");
    static final String WEEK_CARD = "Approve the week's progress";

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
        f.resetYards();
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc); // every persona has PRJ-139 and PRJ-140 unless a test removes one
        flow = new AssignmentFlow(port, jdbc);
    }

    /** PRJ-139: WP-910006 In Progress, 100 h Cutting, E1021 booked 8 h approved on 14 Nov. PRJ-140: WP-910022 In Progress, 200 h Cutting, E1205 booked 8 h approved on 16 Nov. */
    private void hoursInBothProjects() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        f.workpack("WP-910022", "A-2206", "In Progress", "Assigned");
        f.phase("WP-910022", "Cutting", 200);
        f.line("WP-910022", "E1205", "2026-11-16", "Cutting", 8, "Approved", null);
    }

    private void leadershipOnlyPrj139() {
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'leadership' AND project_ref = 'PRJ-140'");
    }

    private JsonNode ok(String persona, String path) {
        HttpResponse<String> response = flow.loggedInAs(persona).get(path);
        assertThat(response.statusCode()).as(persona + " " + path + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    private int status(String persona, String path) {
        return flow.loggedInAs(persona).get(path).statusCode();
    }

    private static JsonNode card(JsonNode work, String column, String task) {
        for (JsonNode c : work.path("statuses")) {
            if (column.equals(c.path("status").asText())) {
                for (JsonNode role : c.path("roles")) {
                    if (task.equals(role.path("task").asText())) {
                        return role;
                    }
                }
            }
        }
        return null;
    }

    /** QA review of PR1: every read is scoped, not only man-hours. Leadership holds PRJ-139 only; the hours, Work Pack and Worker of PRJ-140 must not appear in any of the four. */
    @Test
    void BPA118_everyReadHoldsOnlyTheProjectsOfLeadership() {
        hoursInBothProjects();
        leadershipOnlyPrj139();

        JsonNode packs = ok("leadership", BASE + "work-pack-hours?" + RANGE).path("rows");
        JsonNode manpower = ok("leadership", BASE + "manpower?" + RANGE);
        JsonNode workers = ok("leadership", BASE + "workers?" + RANGE).path("rows");
        JsonNode sheets = ok("leadership", BASE + "time-sheets?" + RANGE).path("rows");

        assertThat(packs).hasSize(1);
        assertThat(packs.get(0).path("workpackNumber").asText()).isEqualTo("WP-910006");
        assertThat(manpower.path("workers").asInt()).as("E1021 only; E1205 booked in PRJ-140").isEqualTo(1);
        assertThat(workers).hasSize(1);
        assertThat(workers.get(0).path("badgeNo").asText()).isEqualTo("E1021");
        assertThat(sheets).as("the time sheet lines of PRJ-139 only").isNotEmpty();
        for (JsonNode line : sheets) {
            assertThat(line.path("workpackNumber").asText()).isEqualTo("WP-910006");
        }
    }

    // --- scenario: Leadership reads each of the six dashboard reads --------------------------------------------------------------------

    @Test
    void BPA118_leadershipReadsEachOfTheSixDashboardReads() {
        hoursInBothProjects();

        List<String> wrong = new ArrayList<>();
        for (String read : SIX) {
            int status = status("leadership", BASE + read + "?" + RANGE);
            if (status != 200) {
                wrong.add("GET " + read + " -> " + status);
            }
        }
        int worker = status("leadership", BASE + "workers/E1021");
        if (worker != 200) {
            wrong.add("GET workers/E1021 -> " + worker);
        }
        assertThat(wrong).as("each read must answer 200 for leadership").isEmpty();
        JsonNode man = ok("leadership", BASE + "man-hours?" + RANGE);
        assertThat(man.path("workpacks").asInt()).as("PRJ-139 and PRJ-140, the two projects of leadership").isEqualTo(2);
        assertThat(man.path("actualHours").asDouble()).isEqualTo(16.0);
    }

    // --- scenario: A project outside the leadership scope is refused -------------------------------------------------------------------

    @Test
    void BPA118_aProjectOutsideTheLeadershipScopeIsRefused() {
        hoursInBothProjects();
        leadershipOnlyPrj139();

        for (String read : SIX) {
            assertThat(status("leadership", BASE + read + "?" + RANGE + "&project=PRJ-140")).as(read + " for a project not assigned").isEqualTo(403);
        }
        JsonNode man = ok("leadership", BASE + "man-hours?" + RANGE);
        assertThat(man.path("workpacks").asInt()).as("with no project parameter the figures exclude PRJ-140").isEqualTo(1);
        assertThat(man.path("actualHours").asDouble()).isEqualTo(8.0);
    }

    // --- scenario: Leadership still cannot call anything else --------------------------------------------------------------------------

    @Test
    void BPA118_leadershipStillCannotCallAnythingElse() {
        TestBrowser leadership = flow.loggedInAs("leadership");

        List<String> wrong = new ArrayList<>();
        for (String path : List.of("/api/v1/tasks", "/api/v1/workpacks/WP-910006/print", "/api/v1/me/notifications", "/api/v1/projects", "/api/v1/hour-journal-headers", "/api/v1/me/dashboard",
                "/api/v1/me/dashboard/")) {
            int status = leadership.get(path).statusCode();
            if (status != 403) {
                wrong.add("GET " + path + " -> " + status);
            }
        }
        for (String path : List.of("/api/v1/assignment-files", "/api/v1/timesheet-files", "/api/v1/tasks/1/complete", BASE + "work", BASE + "man-hours")) {
            int status = leadership.post(path, "{}").statusCode();
            if (status != 403) {
                wrong.add("POST " + path + " -> " + status);
            }
        }
        assertThat(wrong).isEmpty();
    }

    // --- BPA-148: Leadership reads the Work Packs list and detail of its projects, and nothing more of that family ---------------------------------

    @Test
    void BPA148_leadershipReadsTheWorkPacksListAndDetailOfItsProjectsOnly() {
        hoursInBothProjects();
        leadershipOnlyPrj139();

        JsonNode list = ok("leadership", "/api/v1/workpacks");
        List<String> numbers = new ArrayList<>();
        list.forEach(r -> numbers.add(r.path("workpackNumber").asText()));
        assertThat(numbers).contains("WP-910006").doesNotContain("WP-910022");
        assertThat(ok("leadership", "/api/v1/workpacks/WP-910006").path("summary").path("workpackNumber").asText()).isEqualTo("WP-910006");
        assertThat(status("leadership", "/api/v1/workpacks/WP-910022")).as("a Work Pack of a project that is not leadership's").isEqualTo(403);
        assertThat(status("leadership", "/api/v1/workpacks/WP-910006/history")).as("the History tab of its own Work Pack").isEqualTo(200);
        assertThat(status("leadership", "/api/v1/workpacks/WP-910006/open-tasks")).as("the open tasks of its own Work Pack (503 only without the engine)").isNotEqualTo(403);
        assertThat(status("leadership", "/api/v1/workpacks/WP-910022/history")).as("the History of a Work Pack outside its projects").isEqualTo(403);
        assertThat(status("leadership", "/api/v1/workpacks/WP-910006/print")).as("the rest of the Work Pack family stays refused").isEqualTo(403);
        assertThat(flow.loggedInAs("leadership").post("/api/v1/workpacks", "{}").statusCode()).as("no write").isEqualTo(403);
    }

    // --- scenario: A worker detail outside the scope is refused ------------------------------------------------------------------------

    @Test
    void BPA118_aWorkerDetailOutsideTheScopeIsRefused() {
        hoursInBothProjects();
        leadershipOnlyPrj139();

        assertThat(status("leadership", BASE + "workers/E1021")).as("a Worker with a line in PRJ-139").isEqualTo(200);
        assertThat(status("leadership", BASE + "workers/E1205")).as("a Worker whose only line is in PRJ-140").isEqualTo(403);
    }

    // --- scenario: Open weeks and yard names are scoped for leadership -------------------------------------------------------------------

    @Test
    void BPA118_openWeeksAndYardNamesAreScopedForLeadership() {
        f.yard("Yard A", "E1301", "S1");
        f.yard("Yard B", "E1302", "S2");
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null); // Yard A, PRJ-139
        f.workpack("WP-910022", "A-2206", "In Progress", "Assigned");
        f.phase("WP-910022", "Cutting", 200);
        f.line("WP-910022", "E1150", "2026-11-16", "Cutting", 8, "Approved", null); // Yard B, PRJ-140
        f.period("2026-11-19", "CutOff");
        f.progress("WP-910022", "2026-11-19", 40.0, 0); // the open week holds progress of PRJ-140 only
        leadershipOnlyPrj139();

        JsonNode sheets = ok("leadership", BASE + "time-sheets?" + RANGE);
        assertThat(sheets.path("yardSupervisors")).as("only the supervisors of yards with a sheet in the user's projects").extracting(JsonNode::asText).containsExactly("S1");
        assertThat(card(ok("leadership", BASE + "work?" + RANGE), "In Progress", WEEK_CARD)).as("an open week with progress in another project").isNull();

        f.progress("WP-910006", "2026-11-19", 30.0, 0);
        assertThat(card(ok("leadership", BASE + "work?" + RANGE), "In Progress", WEEK_CARD)).as("the same week once PRJ-139 has progress in it").isNotNull();

        assertThat(ok("supervisor", BASE + "time-sheets?" + RANGE).path("yardSupervisors")).as("another persona keeps the contract's list of every yard supervisor")
                .extracting(JsonNode::asText).containsExactly("S1", "S2");
    }

    // --- scenario: Another group's access is unchanged ----------------------------------------------------------------------------------

    @Test
    void BPA118_anotherGroupsAccessIsUnchanged() {
        assertThat(status("project-engineer", BASE + "man-hours?" + RANGE)).isEqualTo(403);
        assertThat(status("production-team", BASE + "work-pack-hours?" + RANGE)).isEqualTo(403);
        assertThat(status("project-engineer", BASE + "manpower?" + RANGE)).isEqualTo(403);
        assertThat(status("project-engineer", BASE + "projects")).as("the project reads stay leadership's only").isEqualTo(403);
        assertThat(status("supervisor", BASE + "work?" + RANGE)).isEqualTo(200);
    }

    // --- scenario: Leadership reads work with no persona shape -----------------------------------------------------------------------------

    @Test
    void BPA118_leadershipReadsWorkWithNoPersonaShape() {
        hoursInBothProjects();

        JsonNode work = ok("leadership", BASE + "work?" + RANGE);

        assertThat(work.path("statuses")).hasSize(3);
        assertThat(work.path("tasksPending").isArray()).as("tasksPending is present").isTrue();
        assertThat(work.path("tasksPending")).as("no persona row is drawn for a group with no department").isEmpty();
    }
}
