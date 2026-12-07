package com.lcs.star.bpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.lcs.star.bpa.api.TestBrowser;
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
 * BPA-139 scenario 4 (S1 of BPA-138): the leadership persona may read the two project paths of the dashboard family and no other. S1 builds no endpoint (the handler is BPA-143),
 * so an allowed path answers 404 now and 200 then: <b>this scenario is met in part</b> (decision of Ahsan, 2 Dec 2026). The other six reads are 403 for leadership, and the two project
 * paths are 403 for every other group (the contract's group, a SecurityConfig rule).
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class DashboardFoundationApiTest {

    static final List<String> PROJECT_PATHS = List.of("/api/v1/me/dashboard/projects", "/api/v1/me/dashboard/projects/PRJ-139");
    /** BPA-118 (decision of the Build Lead, 7 Dec 2026): these six reads are no longer refused to leadership; the expectation below changed from 403 to 200. The Worker page is tested in LeadershipDashboardAccessApiTest. */
    static final List<String> OTHER_READS = List.of("/api/v1/me/dashboard/work", "/api/v1/me/dashboard/man-hours", "/api/v1/me/dashboard/manpower",
            "/api/v1/me/dashboard/time-sheets", "/api/v1/me/dashboard/work-pack-hours", "/api/v1/me/dashboard/workers");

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
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc); // BPA-118 CP2: the project page of PRJ-139 is answered for an assigned user (the handler is built)
    }

    @Test
    void BPA139_leadershipReadsOnlyTheProjectsDashboard() {
        TestBrowser leadership = flow.loggedInAs("leadership");

        List<String> wrong = new ArrayList<>();
        for (String path : PROJECT_PATHS) {
            int status = leadership.get(path).statusCode();
            if (status != 200) { // BPA-118 CP2: the handler is built, so exactly 200 (it was 404 until then); a 500 must not pass
                wrong.add("GET " + path + " -> " + status + " (must be 200 for leadership since BPA-118 checkpoint 2)");
            }
        }
        for (String path : OTHER_READS) {
            int status = leadership.get(path).statusCode();
            if (status != 200) {
                wrong.add("GET " + path + " -> " + status + " (must be 200 for leadership since BPA-118)");
            }
        }

        assertThat(wrong).isEmpty();
    }

    @Test
    void BPA139_everyOtherGroupIsRefusedTheProjectPaths() {
        for (String group : List.of("supervisor", "ppc-team", "project-manager", "production-planner", "cost-controller")) {
            TestBrowser other = flow.loggedInAs(group);
            for (String path : PROJECT_PATHS) {
                HttpResponse<String> response = other.get(path);
                assertThat(response.statusCode()).as(group + " on " + path + ": " + response.body()).isEqualTo(403);
            }
        }
    }
}
