package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.lcs.star.bpa.api.TestBrowser;
import com.lcs.star.bpa.config.PersonaSync;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-122 (epic BPA-117; plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-122.md): the persona {@code leadership} (GM / CFO) signs in and may read the
 * dashboard only. The Gherkin is that of BPA-118 (the Task has none): leadership cannot change data, other groups are refused the dashboard (ASSUMPTION there). The
 * "can read every dashboard endpoint (200)" scenario of BPA-118 cannot be proved here: {@code /api/v1/dashboard/*} is not in the contract, so the path answers 404
 * for leadership until BPA-118 to 121 add it. The table {@link #REFUSED} is the plan's endpoint table (section 2); a path that is not in it is refused by default.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class LeadershipPersonaApiTest {

    static final String LEADERSHIP = "leadership";

    /** Every contract path a leadership user must be refused (method, path); the body of a write is empty. */
    static final List<String[]> REFUSED = List.of(
            new String[] {"GET", "/api/v1/tasks"}, new String[] {"GET", "/api/v1/tasks/1"}, new String[] {"POST", "/api/v1/tasks/1/complete"},
            new String[] {"GET", "/api/v1/workpacks"}, new String[] {"POST", "/api/v1/workpacks"},
            new String[] {"GET", "/api/v1/workpacks/WP-000001"}, new String[] {"GET", "/api/v1/workpacks/WP-000001/history"},
            new String[] {"GET", "/api/v1/workpacks/WP-000001/open-tasks"}, new String[] {"GET", "/api/v1/workpacks/WP-000001/look-ahead"},
            new String[] {"GET", "/api/v1/workpacks/WP-000001/print"}, new String[] {"GET", "/api/v1/workpack-prints"},
            new String[] {"GET", "/api/v1/activities"}, new String[] {"GET", "/api/v1/drawings"}, new String[] {"GET", "/api/v1/materials"},
            new String[] {"GET", "/api/v1/departments"}, new String[] {"GET", "/api/v1/projects/PRJ-139/master-data"},
            new String[] {"GET", "/api/v1/me/notifications"}, new String[] {"GET", "/api/v1/me/variance-alerts"},
            new String[] {"GET", "/api/v1/hour-journal-headers"}, new String[] {"GET", "/api/v1/hour-journal-lines"},
            new String[] {"POST", "/api/v1/assignment-files"}, new String[] {"GET", "/api/v1/assignment-files/template"},
            new String[] {"GET", "/api/v1/assignment-files/1/result"}, new String[] {"POST", "/api/v1/timesheet-files"},
            new String[] {"GET", "/api/v1/timesheet-files/template"}, new String[] {"GET", "/api/v1/timesheet-files/1/result"},
            new String[] {"POST", "/api/v1/completion-reports"}, new String[] {"GET", "/api/v1/completion-reports/1/result"},
            new String[] {"GET", "/api/v1/digital-timesheets"}, new String[] {"GET", "/api/v1/digital-timesheets/1/lines"},
            new String[] {"POST", "/api/v1/digital-timesheets/1/lines"}, new String[] {"PUT", "/api/v1/digital-timesheet-lines/1"},
            new String[] {"DELETE", "/api/v1/digital-timesheet-lines/1"}, new String[] {"POST", "/api/v1/digital-timesheet-lines/1/amendments"},
            new String[] {"GET", "/api/v1/hours-submissions/1"}, new String[] {"GET", "/api/v1/fms-hours-exports/1/file"},
            new String[] {"POST", "/api/v1/timesheet-processes"}, new String[] {"GET", "/api/v1/progress-periods/2026-11-19/workpacks"},
            new String[] {"GET", "/api/v1/progress-periods/2026-11-19/earned-manhours"}, new String[] {"GET", "/api/v1/progress-periods/2026-11-19/cbs-actuals"},
            new String[] {"POST", "/api/v1/progress-periods/2026-11-19/reopen"}, new String[] {"GET", "/api/v1/users"},
            new String[] {"POST", "/api/v1/users/supervisor/projects"}, new String[] {"DELETE", "/api/v1/users/supervisor/projects/PRJ-139"},
            new String[] {"GET", "/api/v1/projects"});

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

    private AssignmentFlow flow;

    @BeforeEach
    void background() {
        flow = new AssignmentFlow(port, jdbc);
        new RevisionFlow(port, jdbc).seedAppUsers(); // the personas as the S22 sync writes them (the sync of IntegrationApp has its own database)
    }

    @Test
    void BPA122_leadershipCanSignIn() {
        TestBrowser leadership = flow.loggedInAs(LEADERSHIP);

        HttpResponse<String> me = leadership.get("/api/v1/me");

        assertThat(me.statusCode()).as(me.body()).isEqualTo(200);
        assertThat(json(me.body()).path("username").asText()).isEqualTo(LEADERSHIP);
        assertThat(groups(json(me.body()))).as("the one Camunda group").containsExactly(LEADERSHIP);
    }

    @Test
    void BPA122_leadershipIsRefusedEverythingOutsideTheShellAndTheDashboard() {
        TestBrowser leadership = flow.loggedInAs(LEADERSHIP);

        List<String> wrong = new ArrayList<>();
        for (String[] call : REFUSED) {
            int status = send(leadership, call[0], call[1]).statusCode();
            if (status != 403) {
                wrong.add(call[0] + " " + call[1] + " -> " + status);
            }
        }

        assertThat(wrong).as("each of these must be 403 for leadership").isEmpty();
    }

    @Test
    void BPA122_leadershipCannotWrite() {
        TestBrowser leadership = flow.loggedInAs(LEADERSHIP);

        assertThat(leadership.get("/api/v1/tasks").statusCode()).as("GET /api/v1/tasks").isEqualTo(403);
        assertThat(leadership.post("/api/v1/assignment-files", "{}").statusCode()).as("POST /api/v1/assignment-files").isEqualTo(403);
        assertThat(leadership.post("/api/v1/timesheet-files", "{}").statusCode()).as("POST /api/v1/timesheet-files").isEqualTo(403);
        assertThat(leadership.post("/api/v1/tasks/1/complete", "{\"variables\":{}}").statusCode()).as("POST /api/v1/tasks/{key}/complete").isEqualTo(403);
    }

    @Test
    void BPA122_shellReadsStillWork() {
        TestBrowser leadership = flow.loggedInAs(LEADERSHIP);

        assertThat(leadership.get("/api/v1/me").statusCode()).as("GET /api/v1/me").isEqualTo(200);
        assertThat(leadership.get("/api/v1/business-date").statusCode()).as("GET /api/v1/business-date").isEqualTo(200);
        assertThat(leadership.get("/api/v1/me/projects").statusCode()).as("GET /api/v1/me/projects").isEqualTo(200);
        assertThat(leadership.post("/api/v1/auth/logout", "").statusCode()).as("POST /api/v1/auth/logout").isEqualTo(204);
    }

    @Test
    void BPA122_otherGroupsAreRefusedTheDashboard() {
        for (String group : PersonaSync.GROUPS.stream().filter(g -> !g.equals(LEADERSHIP)).toList()) { // each other group (QA review)
            TestBrowser other = flow.loggedInAs(group);
            HttpResponse<String> response = other.get("/api/v1/dashboard/manhours?weekEnding=2026-11-19");
            assertThat(response.statusCode()).as(group + " on the dashboard: " + response.body()).isEqualTo(403);
        }
    }

    /** No handler exists for /api/v1/dashboard/* yet (not in the contract), so the answer is 404, not 403: BPA-118 to 121 change this test to 200. */
    @Test
    void BPA122_leadershipReachesTheDashboardPath() {
        TestBrowser leadership = flow.loggedInAs(LEADERSHIP);

        HttpResponse<String> weeks = leadership.get("/api/v1/dashboard/weeks");

        assertThat(weeks.statusCode()).as("not refused by the groups: " + weeks.body()).isEqualTo(404);
    }

    /** Guard (passes before the code): an existing persona keeps its answers on a task read, the Work Packs list and its projects. */
    @Test
    void BPA122_noOtherPersonaChanges() {
        TestBrowser supervisor = flow.loggedInAs("supervisor");

        assertThat(supervisor.get("/api/v1/tasks").statusCode()).as("GET /api/v1/tasks").isEqualTo(200);
        assertThat(supervisor.get("/api/v1/workpacks").statusCode()).as("GET /api/v1/workpacks").isEqualTo(200);
        assertThat(supervisor.get("/api/v1/me/projects").statusCode()).as("GET /api/v1/me/projects").isEqualTo(200);
    }

    private static HttpResponse<String> send(TestBrowser browser, String method, String path) {
        return switch (method) {
            case "GET" -> browser.get(path);
            case "POST" -> browser.post(path, "{}");
            case "PUT" -> browser.put(path, "{}");
            case "DELETE" -> browser.delete(path);
            default -> throw new IllegalArgumentException(method);
        };
    }

    private static List<String> groups(JsonNode me) {
        List<String> groups = new ArrayList<>();
        me.path("groups").forEach(g -> groups.add(g.asText()));
        return groups;
    }
}
