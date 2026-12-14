package com.lcs.star.bpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.lcs.star.bpa.api.TestBrowser;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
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
 * BPA-145 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-145.md; decision of Ahsan, Build Lead, 9 Dec 2026): persona x read, allowed or 403, for the dashboard reads and the module
 * reads of the eleven non-leadership personas. The table is written out here on purpose (not read from SecurityConfig), so the test fails when the rule and the intent differ. "Allowed" means
 * the group rule lets the call in (any answer but 401 or 403: a 404 for an id that does not exist is still allowed). ASSUMPTION until Khitaba confirms: the persona lists (the U-D87 table is not in
 * the repo, Q19). Leadership is not part of the table (BPA-118 owns it); {@link #BPA145_leadershipIsUnchanged} fixes its cells as they are on main.
 * Row {@code digital-timesheets} for production-team is the Book hours task screen's read (plan M2, decision D1); before BPA-145 only the Supervisor could list time sheets (SecurityConfig, BPA-15); the Production Team now reads it too (decision D1).
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class PortalAccessMatrixTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String RANGE = "from=2026-11-13&to=2026-11-19";

    static final String TMA = "time-method-analyst";
    static final String WO = "workpack-owner";
    static final String PE = "project-engineer";
    static final String PP = "production-planner";
    static final String PM = "project-manager";
    static final String PT = "production-team";
    static final String SUP = "supervisor";
    static final String TK = "timekeeper";
    static final String PS = "production-supervisor";
    static final String PPC = "ppc-team";
    static final String CC = "cost-controller";
    static final List<String> ELEVEN = List.of(TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC);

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

    /** One session per persona for the whole class (a login per call would take minutes). */
    private static final Map<String, TestBrowser> SESSIONS = new HashMap<>();

    private AssignmentFlow flow;

    @BeforeEach
    void background() {
        clock.set(TODAY);
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc);
        flow = new AssignmentFlow(port, jdbc);
    }

    private TestBrowser as(String persona) {
        return SESSIONS.computeIfAbsent(persona, flow::loggedInAs);
    }

    private static Arguments read(String name, String path, String... allowed) {
        return Arguments.of(name, path, List.of(allowed));
    }

    /** The reads the portal's dashboard sections and module pages make, and the personas the group rule allows (SecurityConfig, section 2 of the plan). */
    static Stream<Arguments> reads() {
        String d = "/api/v1/me/dashboard/";
        return Stream.of(
                // dashboard reads (sections 3, 4, 6; 7, 8; 9) and the pages Time sheets, Manpower, Man-hours
                read("dashboard work", d + "work?" + RANGE, TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC),
                read("dashboard man-hours", d + "man-hours?" + RANGE, TMA, WO, PP, PM, SUP, TK, PS, PPC, CC),
                read("dashboard work-pack-hours", d + "work-pack-hours?" + RANGE, TMA, WO, PP, PM, SUP, TK, PS, PPC, CC),
                read("dashboard time-sheets", d + "time-sheets?" + RANGE, PT, SUP, TK, PS, PPC),
                read("dashboard manpower", d + "manpower?" + RANGE, PP, PM, PT, SUP, TK, PS, PPC),
                read("dashboard workers", d + "workers?" + RANGE, PP, PM, PT, SUP, TK, PS, PPC),
                // BPA-148: the Worker detail page (Manpower), the same group rule as the list
                read("dashboard worker detail", d + "workers/E10000", PP, PM, PT, SUP, TK, PS, PPC),
                read("dashboard projects (leadership only)", d + "projects"),
                // reads every persona makes (Summary, Needs attention, Projects, Work Packs list and detail, tasks, notifications)
                read("workpacks list", "/api/v1/workpacks", TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC),
                read("workpack detail", "/api/v1/workpacks/WP-000001", TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC),
                read("tasks", "/api/v1/tasks", TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC),
                read("my projects", "/api/v1/me/projects", TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC),
                read("notifications", "/api/v1/me/notifications", TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC),
                read("variance alerts", "/api/v1/me/variance-alerts", TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC),
                read("bell", "/api/v1/me/bell", TMA, WO, PE, PP, PM, PT, SUP, TK, PS, PPC, CC),
                // Book hours (Time sheets page, task screen): the time sheet list is read by the Supervisor and, plan M2, the Production Team
                read("digital-timesheets list", "/api/v1/digital-timesheets?workpackNumber=WP-000001", SUP, PT),
                read("workpack prints", "/api/v1/workpack-prints", TMA, PP, PT),
                // Man-hours and progress tabs
                read("progress week workpacks", "/api/v1/progress-periods/2026-11-19/workpacks", PM, PPC),
                read("progress week cbs-actuals", "/api/v1/progress-periods/2026-11-19/cbs-actuals", CC, PM),
                read("progress week earned-manhours", "/api/v1/progress-periods/2026-11-19/earned-manhours", PM, PPC, CC),
                // Projects > Project assignments (PPC Team)
                read("users", "/api/v1/users", PPC),
                read("projects list", "/api/v1/projects", PPC));
    }

    @ParameterizedTest(name = "BPA145_{0}")
    @MethodSource("reads")
    void BPA145_everyPersonaIsAllowedOrRefusedAsTheTableSays(String name, String path, List<String> allowed) {
        for (String persona : ELEVEN) {
            int status = as(persona).get(path).statusCode();
            if (allowed.contains(persona)) {
                assertThat(status).as(persona + " must be allowed " + path).isNotIn(401, 403);
            } else {
                assertThat(status).as(persona + " must be refused " + path).isEqualTo(403);
            }
        }
    }

    /** Leadership guard: the cells of the {@code leadership} persona as they are on main on 9 Dec 2026. A failure means a change touched Leadership: undo the change, do not edit this test. */
    @Test
    void BPA145_leadershipIsUnchanged() {
        String d = "/api/v1/me/dashboard/";
        for (String path : List.of("/api/v1/me", "/api/v1/business-date", "/api/v1/me/projects", d + "work?" + RANGE, d + "man-hours?" + RANGE,
                d + "manpower?" + RANGE, d + "time-sheets?" + RANGE, d + "work-pack-hours?" + RANGE, d + "workers?" + RANGE, d + "projects",
                "/api/v1/workpacks")) { // BPA-148 (Build Lead, 10 Dec 2026): the Work Packs list is leadership's too; changed on purpose, with its own test in LeadershipDashboardAccessApiTest
            assertThat(as("leadership").get(path).statusCode()).as("leadership must be allowed " + path).isNotIn(401, 403);
        }
        for (String path : List.of("/api/v1/workpacks/WP-000001/print", "/api/v1/tasks", "/api/v1/me/notifications", "/api/v1/me/variance-alerts",
                "/api/v1/me/bell", "/api/v1/digital-timesheets?workpackNumber=WP-000001", "/api/v1/workpack-prints", "/api/v1/projects", "/api/v1/users")) {
            assertThat(as("leadership").get(path).statusCode()).as("leadership must be refused " + path).isEqualTo(403);
        }
    }
}
