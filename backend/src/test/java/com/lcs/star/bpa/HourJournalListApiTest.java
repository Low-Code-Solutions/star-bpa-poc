package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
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
 * BPA-148 (Ahsan, Build Lead, 17 Dec 2026; the prototype's Hour Journal screen of the PPC Team): {@code GET /api/v1/hour-journals}, one row per Work Pack with a Header, in the user's projects,
 * with the Header's estimate and lock and its number of Lines. Not in a Jira story.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class HourJournalListApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String PATH = "/api/v1/hour-journals";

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
        f.workpack("WP-910007", "A-2202", "Released", "AwaitingFile"); // PRJ-139
        f.phase("WP-910007", "Cutting", 60);
        f.workpack("WP-910022", "A-2206", "In Progress", "Assigned"); // PRJ-140
        f.phase("WP-910022", "Cutting", 200);
    }

    private JsonNode rows(String persona) {
        var response = flow.loggedInAs(persona).get(PATH);
        assertThat(response.statusCode()).as(persona + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    private static JsonNode row(JsonNode rows, String number) {
        for (JsonNode r : rows) {
            if (number.equals(r.path("workpackNumber").asText())) {
                return r;
            }
        }
        return null;
    }

    @Test
    void BPA148_theHourJournalListHasOneRowPerWorkPackWithItsHeaderAndLines() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null); // creates the Header (locked) and a Line for E1021
        f.line("WP-910006", "E1099", "2026-11-14", "Cutting", 8, "Approved", null);

        JsonNode rows = rows("ppc-team");

        JsonNode wp = row(rows, "WP-910006");
        assertThat(wp.path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(wp.path("lineCount").asInt()).as("one Line per assigned Worker").isEqualTo(2);
        assertThat(wp.path("locked").asBoolean()).isTrue();
        assertThat(wp.path("estimatedManhours").asDouble()).isEqualTo(100.0);
        assertThat(wp.path("status").asText()).isEqualTo("In Progress");
        assertThat(row(rows, "WP-910007")).as("a Work Pack with no Header has no row").isNull();
    }

    @Test
    void BPA148_theHourJournalListIsLimitedToTheUsersProjects() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null); // PRJ-139
        f.line("WP-910022", "E1021", "2026-11-14", "Cutting", 8, "Approved", null); // PRJ-140
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'ppc-team' AND project_ref = 'PRJ-140'");

        JsonNode rows = rows("ppc-team");

        assertThat(row(rows, "WP-910006")).isNotNull();
        assertThat(row(rows, "WP-910022")).as("PRJ-140 is not the user's").isNull();
    }

    @Test
    void BPA148_onlyPpcCanListTheHourJournals() {
        assertThat(flow.loggedInAs("time-method-analyst").get(PATH).statusCode()).isEqualTo(403);
        assertThat(flow.loggedInAs("supervisor").get(PATH).statusCode()).isEqualTo(403);
        assertThat(flow.loggedInAs("ppc-team").get(PATH).statusCode()).isEqualTo(200);
    }
}
