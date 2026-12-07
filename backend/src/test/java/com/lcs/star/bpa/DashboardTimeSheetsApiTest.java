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
 * BPA-142 (S4 of BPA-138; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-142.md): {@code GET /api/v1/me/dashboard/time-sheets}, one row per time sheet line in the range with its stage and the
 * Yard Supervisor of its Worker's yard. The first five tests are the five Gherkin scenarios of BPA-142, the rest are the plan's extras. Today is 2026-11-19 06:00 UTC; the range is 13 to 19 Nov 2026. The 12
 * Workers of the reference seed sit in Yard A (E1021, E1099, E1201, E1202, E1205, E1207) and Yard B (E1150, E2001, E1203, E1204, E1206, E1208); the yard table is empty until a test fills it.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class DashboardTimeSheetsApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String SHEETS = "/api/v1/me/dashboard/time-sheets";
    static final String RANGE = "from=2026-11-13&to=2026-11-19";
    static final List<String> ALLOWED = List.of("production-team", "supervisor", "timekeeper", "production-supervisor", "ppc-team");
    static final List<String> REFUSED = List.of("project-engineer", "project-manager", "production-planner", "workpack-owner", "time-method-analyst", "cost-controller"); // BPA-118: leadership left this list, it reads this now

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
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc);
        flow = new AssignmentFlow(port, jdbc);
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned"); // PRJ-139
        f.workpack("WP-910007", "A-2202", "In Progress", "Assigned"); // PRJ-139
        f.workpack("WP-910022", "A-2206", "In Progress", "Assigned"); // PRJ-140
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

    /** The row of the line of this Worker on this date (each test uses one line per Worker and date). */
    private static JsonNode row(JsonNode sheets, String workpack, String date) {
        for (JsonNode r : sheets.path("rows")) {
            if (workpack.equals(r.path("workpackNumber").asText()) && date.equals(r.path("workDate").asText())) {
                return r;
            }
        }
        return null;
    }

    // --- the five scenarios of BPA-142 ----------------------------------------------------------------------------------------------

    @Test
    void BPA142_aLineShowsItsStage() {
        f.line("WP-910006", "E1021", "2026-11-13", "Cutting", 8, "Draft", null);
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "TK", Instant.parse("2026-11-14T06:00:00Z"));
        f.line("WP-910006", "E1021", "2026-11-15", "Cutting", 8, "PS", Instant.parse("2026-11-15T06:00:00Z"));
        f.line("WP-910006", "E1021", "2026-11-16", "Cutting", 8, "Ppc", Instant.parse("2026-11-16T06:00:00Z"));
        f.line("WP-910006", "E1021", "2026-11-17", "Cutting", 8, "Returned", null);
        f.line("WP-910006", "E1021", "2026-11-18", "Cutting", 8, "Approved", null);

        JsonNode sheets = ok("supervisor", SHEETS + "?" + RANGE);

        assertThat(row(sheets, "WP-910006", "2026-11-13").path("status").asText()).isEqualTo("Draft");
        assertThat(row(sheets, "WP-910006", "2026-11-14").path("status").asText()).isEqualTo("With Timekeeper");
        assertThat(row(sheets, "WP-910006", "2026-11-15").path("status").asText()).as("With Production Supervisor").isEqualTo("With Production Supervisor");
        assertThat(row(sheets, "WP-910006", "2026-11-16").path("status").asText()).isEqualTo("With PPC Team");
        assertThat(row(sheets, "WP-910006", "2026-11-17").path("status").asText()).isEqualTo("Returned");
        assertThat(row(sheets, "WP-910006", "2026-11-18").path("status").asText()).isEqualTo("Approved");
        JsonNode one = row(sheets, "WP-910006", "2026-11-15");
        assertThat(one.path("phase").asText()).isEqualTo("Cutting");
        assertThat(one.path("hours").asDouble()).isEqualTo(8.0);
    }

    @Test
    void BPA142_eachRowCarriesTheSupervisorOfItsYard() {
        f.yard("Yard A", "E1301", "S1");
        f.yard("Yard B", "E1302", "S2");
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null); // Yard A
        f.line("WP-910007", "E1150", "2026-11-14", "Cutting", 8, "Approved", null); // Yard B

        JsonNode sheets = ok("supervisor", SHEETS + "?" + RANGE);

        assertThat(row(sheets, "WP-910006", "2026-11-14").path("yardSupervisor").asText()).isEqualTo("S1");
        assertThat(row(sheets, "WP-910007", "2026-11-14").path("yardSupervisor").asText()).isEqualTo("S2");
        assertThat(sheets.path("yardSupervisors")).extracting(JsonNode::asText).containsExactly("S1", "S2");
    }

    @Test
    void BPA142_aWorkerWithNoYardMappingIsStillListed() {
        f.yard("Yard A", "E1301", "S1");
        f.workLocation("E1021", null); // no work_location
        f.workLocation("E1099", "Yard Z"); // a location with no yard row
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        f.line("WP-910007", "E1099", "2026-11-14", "Cutting", 6, "Approved", null);

        JsonNode sheets = ok("supervisor", SHEETS + "?" + RANGE);

        assertThat(sheets.path("rows")).hasSize(2);
        assertThat(row(sheets, "WP-910006", "2026-11-14").has("yardSupervisor")).as("no work_location: no Yard Supervisor").isFalse();
        assertThat(row(sheets, "WP-910007", "2026-11-14").has("yardSupervisor")).as("no yard row: no Yard Supervisor").isFalse();
    }

    @Test
    void BPA142_onlyMyProjects() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null); // PRJ-139
        f.line("WP-910022", "E1021", "2026-11-15", "Cutting", 8, "Approved", null); // PRJ-140
        onlyPrj139("supervisor");

        HttpResponse<String> refused = get("supervisor", SHEETS + "?" + RANGE + "&project=PRJ-140");
        assertThat(refused.statusCode()).as(refused.body()).isEqualTo(403);
        assertThat(json(refused.body()).path("detail").asText()).isEqualTo("Project PRJ-140 is not assigned to you");

        JsonNode mine = ok("supervisor", SHEETS + "?" + RANGE);
        assertThat(mine.path("rows")).as("with no project parameter the PRJ-140 line is left out").hasSize(1);
        assertThat(mine.path("rows").get(0).path("workpackNumber").asText()).isEqualTo("WP-910006");
    }

    @Test
    void BPA142_anotherGroupIsRefused() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        for (String group : REFUSED) {
            assertThat(get(group, SHEETS + "?" + RANGE).statusCode()).as(group).isEqualTo(403);
        }
        for (String group : ALLOWED) {
            assertThat(get(group, SHEETS + "?" + RANGE).statusCode()).as(group).isEqualTo(200);
        }
    }

    // --- extras ---------------------------------------------------------------------------------------------------------------------

    @Test
    void BPA142_theRangeIsInclusiveAndRejectedLinesAreLeftOut() {
        f.line("WP-910006", "E1021", "2026-11-12", "Cutting", 1, "Approved", null); // the day before
        f.line("WP-910006", "E1021", "2026-11-13", "Cutting", 2, "Approved", null); // the start date
        f.line("WP-910006", "E1021", "2026-11-19", "Cutting", 3, "Approved", null); // the end date
        f.line("WP-910006", "E1021", "2026-11-20", "Cutting", 4, "Approved", null); // the day after
        f.line("WP-910007", "E1099", "2026-11-15", "Cutting", 5, "Rejected", null); // no status in the contract

        JsonNode sheets = ok("supervisor", SHEETS + "?" + RANGE);

        List<String> dates = new ArrayList<>();
        sheets.path("rows").forEach(r -> dates.add(r.path("workDate").asText()));
        assertThat(dates).containsExactly("2026-11-13", "2026-11-19");
    }

    @Test
    void BPA142_theIdIsTheLineIdAndRowsFollowTheWorkDate() {
        f.line("WP-910006", "E1021", "2026-11-16", "Welding", 8, "Approved", null);
        f.line("WP-910007", "E1099", "2026-11-14", "Cutting", 8, "Approved", null);

        JsonNode sheets = ok("supervisor", SHEETS + "?" + RANGE);

        assertThat(sheets.path("rows")).extracting(r -> r.path("workDate").asText()).containsExactly("2026-11-14", "2026-11-16");
        String id = sheets.path("rows").get(0).path("id").asText();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.digital_timesheet_line WHERE id = CAST(? AS uuid)", Integer.class, id)).isEqualTo(1);
    }

    @Test
    void BPA142_datesFollowTheSameRulesAsTheOtherReads() {
        assertThat(get("supervisor", SHEETS + "?from=2026-11-19&to=2026-11-13").statusCode()).isEqualTo(400);
        assertThat(get("supervisor", SHEETS + "?from=2026-11-13").statusCode()).isEqualTo(400);
        assertThat(get("supervisor", SHEETS + "?to=2026-11-19").statusCode()).isEqualTo(400);
    }

    @Test
    void BPA142_aUserWithNoProjectGetsEmptyRowsAndEverySupervisor() {
        f.yard("Yard A", "E1301", "S1");
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'supervisor'");

        JsonNode sheets = ok("supervisor", SHEETS + "?" + RANGE);

        assertThat(sheets.path("rows")).isEmpty();
        assertThat(sheets.path("yardSupervisors")).extracting(JsonNode::asText).containsExactly("S1");
    }

    @Test
    void BPA142_unauthenticatedIs401() {
        assertThat(new TestBrowser(port).get(SHEETS + "?" + RANGE).statusCode()).isEqualTo(401);
    }
}
