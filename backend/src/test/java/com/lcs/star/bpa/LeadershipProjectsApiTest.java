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
 * BPA-118 checkpoint 2 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-118.md; decision of Ahsan, Build Lead, 7 Dec 2026, which reverses the 3 Dec decision that the project reads stay
 * on WireMock for leadership): the two project reads of BPA-143, {@code GET /api/v1/me/dashboard/projects} and {@code /projects/{projectRef}}, from the POC database, scoped to the user's projects.
 * The page carries the identity and the four totals; its nine sections are checkpoint 7. Today is 2026-11-19 06:00 UTC. Rows are written by {@link DashboardFixture}.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class LeadershipProjectsApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String LIST = "/api/v1/me/dashboard/projects";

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
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc);
        flow = new AssignmentFlow(port, jdbc);
        jdbc.update("DELETE FROM bpa.project_info");
        jdbc.update("INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by) VALUES ('PRJ-139', 'Synthetic Module Package A', 'In Progress', 'On track', 'test', 'test')");
        jdbc.update("UPDATE bpa.project_info SET yard_construction = 'Fabrication & Erection' WHERE project_ref = 'PRJ-139'"); // BPA-148 (ASSUMPTION): PRJ-140 has none
        jdbc.update("INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by) VALUES ('PRJ-140', 'Synthetic Module Package B', 'Planned', 'Not started', 'test', 'test')");
    }

    /**
     * PRJ-139: WP-910006 In Progress (A-2201, Cutting 100 h), WP-910007 Completed (A-2202, Welding 50 h), WP-910008 Draft (not counted); locked week 12 Nov and an open week 19 Nov. Earned 60 + 15 at the
     * locked week of 12 Nov (30% and 10% of 200 and 150 are the percentages; the stored hours are what counts), plan 40 + 30 up to 12 Nov (100 on 19 Nov is later), approved actual 8 h by 12 Nov
     * (a line on 14 Nov, a Draft line and a Returned line do not count). PRJ-140: WP-910021 Draft only, so not live.
     */
    private void projects() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.workpack("WP-910007", "A-2202", "Completed", "Assigned");
        f.phase("WP-910007", "Welding", 50);
        f.workpack("WP-910008", "A-2201", "Draft", null);
        f.phase("WP-910008", "Cutting", 999);
        f.workpack("WP-910021", "A-2206", "Draft", null);
        f.period("2026-11-12", "Locked");
        f.period("2026-11-19", "CutOff");
        f.activityProgress("A-2201", "2026-11-12", 30, 60.0);
        f.activityProgress("A-2202", "2026-11-12", 10, 15.0);
        f.activityProgress("A-2201", "2026-11-19", 90, 999.0);
        f.planWeek("A-2201", "2026-11-05", 40);
        f.planWeek("A-2201", "2026-11-12", 30);
        f.planWeek("A-2201", "2026-11-19", 100);
        f.line("WP-910006", "E1021", "2026-11-10", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-09", "Cutting", 8, "Draft", null);
        f.line("WP-910006", "E1021", "2026-11-08", "Cutting", 8, "Returned", null);
    }

    private JsonNode ok(String path) {
        HttpResponse<String> response = flow.loggedInAs("leadership").get(path);
        assertThat(response.statusCode()).as(path + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    private static JsonNode row(JsonNode projects, String ref) {
        for (JsonNode r : projects.path("rows")) {
            if (ref.equals(r.path("projectRef").asText())) {
                return r;
            }
        }
        throw new AssertionError("no row " + ref + " in " + projects);
    }

    private String firstActivity(String project, String column) {
        return jdbc.queryForObject("SELECT a." + column + " FROM bpa.activity a JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE b.project_ref = ? ORDER BY a.activity_ref LIMIT 1", String.class, project);
    }

    // --- the list ------------------------------------------------------------------------------------------------------------------------

    @Test
    void BPA118_theProjectListShowsTheLeadershipProjectsWithTheirFigures() {
        projects();

        JsonNode p = row(ok(LIST), "PRJ-139");

        assertThat(p.path("name").asText()).isEqualTo("Synthetic Module Package A");
        assertThat(p.path("stage").asText()).isEqualTo("In Progress");
        assertThat(p.path("health").asText()).as("stored text, never computed").isEqualTo("On track");
        assertThat(p.path("facilityType").asText()).as("the first activity by reference").isEqualTo(firstActivity("PRJ-139", "fac_type"));
        assertThat(p.path("crpoNo").asText()).isEqualTo(firstActivity("PRJ-139", "fac_crpo"));
        assertThat(p.path("yardConstruction").asText()).as("project_info.yard_construction, stored text (BPA-148)").isEqualTo("Fabrication & Erection");
        assertThat(row(ok(LIST), "PRJ-140").path("yardConstruction").isMissingNode() || row(ok(LIST), "PRJ-140").path("yardConstruction").isNull()).as("a project with none has no yard construction").isTrue();
        assertThat(p.path("live").asBoolean()).isTrue();
        assertThat(p.path("workpacks").asInt()).as("In Progress and Completed; the Draft is not counted").isEqualTo(2);
        assertThat(p.path("estimatedHours").asDouble()).isEqualTo(150.0);
        assertThat(p.path("earnedPct").asDouble()).as("stored earned 75 h of 150 h at the last Locked week").isEqualTo(50.0);
        assertThat(p.path("deltaHours").asDouble()).as("earned 75 minus plan 70 up to the locked week").isEqualTo(5.0);
        assertThat(p.path("actualHours").asDouble()).as("approved lines up to the end of the locked week").isEqualTo(8.0);
    }

    @Test
    void BPA118_aProjectWithNoWorkPackInProgressIsListedWithItsIdentityOnly() {
        projects();

        JsonNode p = row(ok(LIST), "PRJ-140");

        assertThat(p.path("live").asBoolean()).isFalse();
        assertThat(p.path("name").asText()).isEqualTo("Synthetic Module Package B");
        assertThat(p.path("stage").asText()).isEqualTo("Planned");
        assertThat(p.path("health").asText()).isEqualTo("Not started");
        for (String absent : new String[] {"workpacks", "estimatedHours", "earnedPct", "deltaHours", "actualHours"}) {
            assertThat(p.has(absent)).as(absent + " is absent when the project is not live").isFalse();
        }
    }

    @Test
    void BPA118_theProjectListHoldsOnlyTheProjectsOfTheUser() {
        projects();
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'leadership' AND project_ref = 'PRJ-140'");

        JsonNode rows = ok(LIST).path("rows");

        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).path("projectRef").asText()).isEqualTo("PRJ-139");
    }

    @Test
    void BPA118_aProjectWithNoInfoRowIsListedByItsReference() {
        projects();
        jdbc.update("DELETE FROM bpa.project_info WHERE project_ref = 'PRJ-140'");

        JsonNode p = row(ok(LIST), "PRJ-140");

        assertThat(p.path("name").asText()).as("the reference when the row has none").isEqualTo("PRJ-140");
        assertThat(p.path("stage").asText()).isEqualTo("Not set");
        assertThat(p.path("health").asText()).isEqualTo("Not set");
    }

    @Test
    void BPA118_aLiveProjectWithNoLockedWeekHasCountsButNoEarnedFigures() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.period("2026-11-19", "CutOff");

        JsonNode p = row(ok(LIST), "PRJ-139");

        assertThat(p.path("live").asBoolean()).isTrue();
        assertThat(p.path("workpacks").asInt()).isEqualTo(1);
        assertThat(p.path("estimatedHours").asDouble()).isEqualTo(100.0);
        for (String absent : new String[] {"earnedPct", "deltaHours", "actualHours"}) {
            assertThat(p.has(absent)).as(absent + " needs a locked week").isFalse();
        }
        assertThat(ok(LIST + "/PRJ-139").has("totals")).as("the page has no totals without a locked week").isFalse();
    }

    // --- the page ------------------------------------------------------------------------------------------------------------------------

    @Test
    void BPA118_aLiveProjectPageCarriesTheIdentityAndTheFourTotals() {
        projects();

        JsonNode page = ok(LIST + "/PRJ-139");

        assertThat(page.path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(page.path("name").asText()).isEqualTo("Synthetic Module Package A");
        assertThat(page.path("live").asBoolean()).isTrue();
        JsonNode t = page.path("totals");
        assertThat(t.path("estimatedHours").asDouble()).isEqualTo(150.0);
        assertThat(t.path("workpacks").asInt()).isEqualTo(2);
        assertThat(t.path("earnedHours").asDouble()).isEqualTo(75.0);
        assertThat(t.path("earnedPct").asDouble()).isEqualTo(50.0);
        assertThat(t.path("planHours").asDouble()).isEqualTo(70.0);
        assertThat(t.path("deltaHours").asDouble()).isEqualTo(5.0);
        assertThat(t.path("actualHours").asDouble()).isEqualTo(8.0);
        assertThat(t.path("week").asInt()).as("the ISO week of the Thursday 12 Nov 2026").isEqualTo(46);
        assertThat(t.path("actualWeek").asInt()).isEqualTo(46);
        // changed in BPA-118 PR 3 (checkpoint 7): the nine lists are now filled for a live project (LeadershipProjectDetailApiTest covers them)
        assertThat(page.has("facilities")).as("a live project carries its nine lists").isTrue();
    }

    @Test
    void BPA118_aProjectThatIsNotLiveHasNoTotals() {
        projects();

        JsonNode page = ok(LIST + "/PRJ-140");

        assertThat(page.path("live").asBoolean()).isFalse();
        assertThat(page.path("stage").asText()).isEqualTo("Planned");
        assertThat(page.has("totals")).isFalse();
    }

    @Test
    void BPA118_aProjectThatIsNotTheUsersOrDoesNotExistIsRefusedAlike() {
        projects();
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'leadership' AND project_ref = 'PRJ-140'");

        HttpResponse<String> other = flow.loggedInAs("leadership").get(LIST + "/PRJ-140");
        HttpResponse<String> unknown = flow.loggedInAs("leadership").get(LIST + "/PRJ-999");

        assertThat(other.statusCode()).isEqualTo(403);
        assertThat(json(other.body()).path("detail").asText()).isEqualTo("Project PRJ-140 is not assigned to you");
        assertThat(unknown.statusCode()).as("the answer does not say whether the project exists").isEqualTo(403);
        assertThat(json(unknown.body()).path("detail").asText()).isEqualTo("Project PRJ-999 is not assigned to you");
    }

    @Test
    void BPA118_everyOtherGroupIsStillRefusedTheProjectReads() {
        for (String group : new String[] {"supervisor", "ppc-team", "project-manager", "production-planner", "cost-controller"}) {
            assertThat(flow.loggedInAs(group).get(LIST).statusCode()).as(group).isEqualTo(403);
            assertThat(flow.loggedInAs(group).get(LIST + "/PRJ-139").statusCode()).as(group).isEqualTo(403);
        }
    }
}
