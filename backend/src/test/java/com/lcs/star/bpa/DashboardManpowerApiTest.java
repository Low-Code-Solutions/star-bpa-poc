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
 * BPA-141 (S3 of BPA-138; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-141.md): the three Worker reads {@code GET /api/v1/me/dashboard/manpower}, {@code /workers} and
 * {@code /workers/{badgeNo}}, from the POC database, scoped to the user's projects. The first six tests are the six Gherkin scenarios of BPA-141, the rest are the plan's extras.
 * Today is 2026-11-19 06:00 UTC; the range is 13 to 19 Nov 2026. Rows are written by {@link DashboardFixture} on top of the reference seed (12 Workers, only E2001 an agency Worker).
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class DashboardManpowerApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String MANPOWER = "/api/v1/me/dashboard/manpower";
    static final String WORKERS = "/api/v1/me/dashboard/workers";
    static final String RANGE = "from=2026-11-13&to=2026-11-19";
    static final List<String> ALLOWED = List.of("production-planner", "production-team", "supervisor", "timekeeper", "production-supervisor", "ppc-team", "project-manager");
    static final List<String> REFUSED = List.of("project-engineer", "time-method-analyst", "workpack-owner", "cost-controller"); // BPA-118: leadership left this list, it reads this now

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
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc);
        flow = new AssignmentFlow(port, jdbc);
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned"); // PRJ-139
        f.phase("WP-910006", "Cutting", 100);
        f.phase("WP-910006", "Welding", 60);
        f.workpack("WP-910007", "A-2202", "In Progress", "Assigned"); // PRJ-139
        f.phase("WP-910007", "Cutting", 100);
        f.workpack("WP-910022", "A-2206", "In Progress", "Assigned"); // PRJ-140
        f.phase("WP-910022", "Cutting", 200);
    }

    private void onlyPrj139(String persona) {
        jdbc.update("DELETE FROM bpa.user_project WHERE username = ? AND project_ref = 'PRJ-140'", persona);
    }

    private JsonNode ok(String persona, String path) {
        HttpResponse<String> response = flow.loggedInAs(persona).get(path);
        assertThat(response.statusCode()).as(persona + " " + path + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    private HttpResponse<String> get(String persona, String path) {
        return flow.loggedInAs(persona).get(path);
    }

    private static JsonNode row(JsonNode workers, String badge) {
        for (JsonNode r : workers.path("rows")) {
            if (badge.equals(r.path("badgeNo").asText())) {
                return r;
            }
        }
        return null;
    }

    /** Six Workers with an Approved line in the range, on two Work Packs of PRJ-139. */
    private void sixWorkersWithHours() {
        int day = 13;
        for (String w : List.of("E1021", "E1099", "E1201", "E1202", "E1203", "E1204")) {
            f.line(day % 2 == 0 ? "WP-910006" : "WP-910007", w, "2026-11-" + day, "Cutting", 8, "Approved", null);
            day++;
        }
    }

    // --- the six scenarios of BPA-141 ---------------------------------------------------------------------------------------------

    @Test
    void BPA141_manpowerCountsDirectHireRentalAndLeave() {
        sixWorkersWithHours();
        f.agency("E1203", true);
        f.agency("E1204", true);
        f.leave("E1099", "2026-11-14", "2026-11-15");

        JsonNode m = ok("project-manager", MANPOWER + "?" + RANGE);

        assertThat(m.path("workers").asInt()).isEqualTo(6);
        assertThat(m.path("directHire").asInt()).isEqualTo(4);
        assertThat(m.path("rental").asInt()).isEqualTo(2);
        assertThat(m.path("onLeave").asInt()).isEqualTo(1);
    }

    @Test
    void BPA141_aLeaveEndingOnTheLastSelectedDayCounts() {
        sixWorkersWithHours();
        f.leave("E1099", "2026-11-17", "2026-11-19"); // ends on the selected end date
        f.leave("E1201", "2026-11-20", "2026-11-22"); // starts the day after
        f.leave("E1202", "2026-11-10", "2026-11-12"); // ended the day before the start

        JsonNode m = ok("project-manager", MANPOWER + "?" + RANGE);

        assertThat(m.path("onLeave").asInt()).as("only the leave ending on 19 Nov overlaps the range").isEqualTo(1);
        JsonNode workers = ok("project-manager", WORKERS + "?" + RANGE);
        assertThat(row(workers, "E1099").path("onLeave").asBoolean()).isTrue();
        assertThat(row(workers, "E1201").path("onLeave").asBoolean()).isFalse();
    }

    @Test
    void BPA141_theWorkerPageSplitsApprovedAndInApprovalHours() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-15", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-16", "Welding", 8, "TK", Instant.parse("2026-11-16T06:00:00Z"));
        f.line("WP-910006", "E1021", "2026-11-17", "Welding", 8, "Draft", null);
        f.line("WP-910006", "E1021", "2026-11-18", "Welding", 8, "Returned", null);
        f.line("WP-910006", "E1021", "2026-11-19", "Welding", 8, "Rejected", null);

        JsonNode w = ok("project-manager", WORKERS + "/E1021");

        double approved = 0;
        double inApproval = 0;
        for (JsonNode h : w.path("hours")) {
            approved += h.path("approvedHours").asDouble();
            inApproval += h.path("inApprovalHours").asDouble();
            assertThat(h.path("workpackNumber").asText()).isEqualTo("WP-910006");
            assertThat(h.path("projectRef").asText()).isEqualTo("PRJ-139");
        }
        assertThat(approved).as("16 h Approved").isEqualTo(16.0);
        assertThat(inApproval).as("8 h With Timekeeper; Draft, Returned and Rejected are in neither").isEqualTo(8.0);
        assertThat(w.path("badgeNo").asText()).isEqualTo("E1021");
    }

    @Test
    void BPA148_theWorkerPageNamesTheYardSupervisorWhenTheYardHasOne() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        f.yard("Yard A", "E1301", "Yard Supervisor 004");
        f.workLocation("E1021", "Yard A");

        assertThat(ok("project-manager", WORKERS + "/E1021").path("yardSupervisor").asText()).isEqualTo("Yard Supervisor 004");

        jdbc.execute("TRUNCATE bpa.yard");
        assertThat(ok("project-manager", WORKERS + "/E1021").has("yardSupervisor")).as("no yard row: the field is absent").isFalse();
    }

    @Test
    void BPA141_anUnknownWorkerIs404() {
        HttpResponse<String> response = get("project-manager", WORKERS + "/E99999");

        assertThat(response.statusCode()).as(response.body()).isEqualTo(404);
        assertThat(json(response.body()).path("detail").asText()).isEqualTo("Worker not found");
        assertThat(get("project-manager", WORKERS + "/e1021").statusCode()).as("a badge that is not in the pattern is also 404").isEqualTo(404);
    }

    @Test
    void BPA141_aWorkerWithNoHoursInMyProjectsIs403() {
        f.line("WP-910022", "E1150", "2026-11-16", "Cutting", 8, "Approved", null); // PRJ-140 only
        onlyPrj139("project-manager");

        HttpResponse<String> response = get("project-manager", WORKERS + "/E1150");

        assertThat(response.statusCode()).as(response.body()).isEqualTo(403);
        assertThat(json(response.body()).path("detail").asText()).as("the Worker is not named in the detail").doesNotContain("E1150");
        flowAssignBoth("project-manager");
        assertThat(get("project-manager", WORKERS + "/E1150").statusCode()).as("with PRJ-140 assigned the Worker is reachable").isEqualTo(200);
    }

    private void flowAssignBoth(String persona) {
        jdbc.update("INSERT INTO bpa.user_project (username, project_ref, created_by, updated_by) VALUES (?, 'PRJ-140', 'test', 'test') ON CONFLICT DO NOTHING", persona);
    }

    @Test
    void BPA141_anotherGroupIsRefused() {
        sixWorkersWithHours();
        for (String group : REFUSED) {
            for (String path : List.of(MANPOWER + "?" + RANGE, WORKERS + "?" + RANGE, WORKERS + "/E1021")) {
                assertThat(get(group, path).statusCode()).as(group + " " + path).isEqualTo(403);
            }
        }
        for (String group : ALLOWED) {
            assertThat(get(group, MANPOWER + "?" + RANGE).statusCode()).as(group + " manpower").isEqualTo(200);
            assertThat(get(group, WORKERS + "?" + RANGE).statusCode()).as(group + " workers").isEqualTo(200);
            assertThat(get(group, WORKERS + "/E1021").statusCode()).as(group + " worker").isEqualTo(200);
        }
    }

    // --- extras ---------------------------------------------------------------------------------------------------------------------

    @Test
    void BPA141_theWorkersListColumns() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        f.line("WP-910007", "E1021", "2026-11-15", "Cutting", 4, "Draft", null);
        f.line("WP-910006", "E1099", "2026-11-16", "Cutting", 6, "Approved", null);
        f.agency("E1099", true);

        JsonNode workers = ok("project-manager", WORKERS + "?" + RANGE);

        JsonNode e1021 = row(workers, "E1021");
        assertThat(e1021.path("name").asText()).isEqualTo("Worker E1021");
        assertThat(e1021.path("position").asText()).isEqualTo(jdbc.queryForObject("SELECT role FROM bpa.worker WHERE employee_ref = 'E1021'", String.class));
        assertThat(e1021.path("employeeType").asText()).isEqualTo("Direct Hire");
        assertThat(e1021.path("workpackCount").asInt()).as("two Work Packs, never their list").isEqualTo(2);
        assertThat(e1021.path("hours").asDouble()).as("non-Rejected lines in the range, Approved and Draft").isEqualTo(12.0);
        assertThat(row(workers, "E1099").path("employeeType").asText()).isEqualTo("Rental");
        assertThat(workers.path("rows")).extracting(r -> r.path("badgeNo").asText()).containsExactly("E1021", "E1099");
    }

    @Test
    void BPA141_aWorkerWithOnlyRejectedLinesOrOutsideTheDatesIsNotCounted() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Rejected", null);
        f.line("WP-910006", "E1099", "2026-11-12", "Cutting", 8, "Approved", null); // the day before
        f.line("WP-910006", "E1201", "2026-11-20", "Cutting", 8, "Approved", null); // the day after
        f.line("WP-910022", "E1202", "2026-11-16", "Cutting", 8, "Approved", null); // PRJ-140
        onlyPrj139("project-manager");

        assertThat(ok("project-manager", MANPOWER + "?" + RANGE).path("workers").asInt()).isZero();
        assertThat(ok("project-manager", WORKERS + "?" + RANGE).path("rows")).isEmpty();
    }

    @Test
    void BPA141_positionsAreCountedByRole() {
        sixWorkersWithHours();
        f.agency("E1203", true);

        JsonNode m = ok("project-manager", MANPOWER + "?" + RANGE);

        int total = 0;
        for (JsonNode p : m.path("positions")) {
            int expected = jdbc.queryForObject("SELECT count(*) FROM bpa.worker WHERE role = ? AND employee_ref IN ('E1021','E1099','E1201','E1202','E1203','E1204')", Integer.class,
                    p.path("position").asText());
            assertThat(p.path("directHire").asInt() + p.path("rental").asInt()).as(p.path("position").asText()).isEqualTo(expected);
            total += expected;
        }
        assertThat(total).isEqualTo(6);
    }

    @Test
    void BPA141_datesAndProjectsFollowTheSameRulesAsTheOtherReads() {
        sixWorkersWithHours();
        onlyPrj139("project-manager");
        for (String path : List.of(MANPOWER, WORKERS)) {
            assertThat(get("project-manager", path + "?from=2026-11-19&to=2026-11-13").statusCode()).as(path + " from after to").isEqualTo(400);
            assertThat(get("project-manager", path + "?from=2026-11-13").statusCode()).as(path + " one date alone").isEqualTo(400);
            HttpResponse<String> foreign = get("project-manager", path + "?" + RANGE + "&project=PRJ-140");
            assertThat(foreign.statusCode()).isEqualTo(403);
            assertThat(json(foreign.body()).path("detail").asText()).isEqualTo("Project PRJ-140 is not assigned to you");
        }
    }

    @Test
    void BPA141_aUserWithNoProjectGetsZeroFiguresNotAnError() {
        sixWorkersWithHours();
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'project-manager'");

        JsonNode m = ok("project-manager", MANPOWER + "?" + RANGE);

        assertThat(m.path("workers").asInt()).isZero();
        assertThat(m.path("directHire").asInt()).isZero();
        assertThat(ok("project-manager", WORKERS + "?" + RANGE).path("rows")).isEmpty();
        assertThat(get("project-manager", WORKERS + "/E1021").statusCode()).as("no project: no Worker is reachable").isEqualTo(403);
    }

    @Test
    void BPA141_theDetailIgnoresTheDatesAndFollowsTheClockForLeave() {
        f.line("WP-910006", "E1099", "2026-10-20", "Cutting", 5, "Approved", null); // long before any range
        f.leave("E1099", "2026-11-18", "2026-11-20");

        JsonNode w = ok("project-manager", WORKERS + "/E1099");

        assertThat(w.path("hours")).hasSize(1);
        assertThat(w.path("hours").get(0).path("approvedHours").asDouble()).isEqualTo(5.0);
        assertThat(w.path("onLeave").asBoolean()).as("leave 18 to 20 Nov covers today, 19 Nov").isTrue();
        assertThat(w.path("department").asText()).isEqualTo(jdbc.queryForObject("SELECT department_ref FROM bpa.worker WHERE employee_ref = 'E1099'", String.class));
        assertThat(w.path("employeeType").asText()).isEqualTo("Direct Hire");
    }

    @Test
    void BPA141_theTimeSheetLinesCarryTheStageAsTheStatus() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-15", "Cutting", 8, "TK", Instant.parse("2026-11-15T06:00:00Z"));
        f.line("WP-910007", "E1021", "2026-11-16", "Cutting", 8, "PS", Instant.parse("2026-11-16T06:00:00Z"));
        f.line("WP-910007", "E1021", "2026-11-17", "Cutting", 8, "Ppc", Instant.parse("2026-11-17T06:00:00Z"));
        f.line("WP-910007", "E1021", "2026-11-18", "Cutting", 8, "Draft", null);
        f.line("WP-910007", "E1021", "2026-11-19", "Cutting", 8, "Returned", null);
        f.line("WP-910007", "E1021", "2026-11-13", "Cutting", 8, "Rejected", null);

        JsonNode w = ok("project-manager", WORKERS + "/E1021");

        List<String> statuses = new ArrayList<>();
        w.path("timeSheets").forEach(t -> statuses.add(t.path("status").asText()));
        assertThat(statuses).containsExactlyInAnyOrder("Approved", "With Timekeeper", "With Production Supervisor", "With PPC Team", "Draft", "Returned");
        JsonNode first = w.path("timeSheets").get(0);
        assertThat(first.path("id").asText()).isNotBlank();
        assertThat(first.path("workpackNumber").asText()).startsWith("WP-");
    }

    @Test
    void BPA141_unauthenticatedIs401() {
        TestBrowser nobody = new TestBrowser(port);
        for (String path : List.of(MANPOWER + "?" + RANGE, WORKERS + "?" + RANGE, WORKERS + "/E1021")) {
            assertThat(nobody.get(path).statusCode()).as(path).isEqualTo(401);
        }
    }
}
