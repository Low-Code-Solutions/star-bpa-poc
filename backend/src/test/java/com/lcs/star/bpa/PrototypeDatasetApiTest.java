package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.lcs.star.bpa.config.DemoProjectAssignment;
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
 * BPA-148 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-148.md): the dashboards on the prototype's 120-project dataset, read through the real API as each persona. The
 * application starts with the three Flyway locations of the demo stack (db/migration, db/demo, db/demo-prototype); the persona rows are written as the persona sync does, and
 * {@link DemoProjectAssignment} gives every persona every project. Today is 2026-11-19 06:00 UTC, the week of the prototype's default view (13 to 19 Nov).
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class PrototypeDatasetApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String LIST = "/api/v1/me/dashboard/projects";
    static final String RANGE = "from=2026-11-13&to=2026-11-19";
    static final List<String> ALL_PERSONAS = List.of("time-method-analyst", "project-engineer", "production-planner", "production-team", "ppc-team", "supervisor", "workpack-owner", "timekeeper",
            "production-supervisor", "cost-controller", "project-manager", "leadership");
    /** The groups SecurityConfig lets read each figure (BPA-140 to BPA-142, BPA-118); the others are refused. */
    static final List<String> MAN_GROUPS = List.of("time-method-analyst", "production-planner", "workpack-owner", "supervisor", "timekeeper", "production-supervisor", "ppc-team", "project-manager",
            "cost-controller", "leadership");
    static final List<String> MANPOWER_GROUPS = List.of("production-planner", "production-team", "supervisor", "timekeeper", "production-supervisor", "ppc-team", "project-manager", "leadership");
    static final List<String> SHEET_GROUPS = List.of("production-team", "supervisor", "timekeeper", "production-supervisor", "ppc-team", "leadership");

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
        registry.add("spring.flyway.locations", () -> "classpath:db/migration,classpath:db/demo,classpath:db/demo-prototype"); // what the profiles local and showcase set
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AssignmentFileApiTest.TestClock clock;

    private AssignmentFlow flow;

    @BeforeEach
    void background() {
        clock.set(TODAY);
        new RevisionFlow(port, jdbc).seedAppUsers(); // the persona sync writes app_user in the real stack
        new DemoProjectAssignment(jdbc).assign();
        flow = new AssignmentFlow(port, jdbc);
    }

    private JsonNode ok(String persona, String path) {
        HttpResponse<String> response = flow.loggedInAs(persona).get(path);
        assertThat(response.statusCode()).as(persona + " " + path + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    @Test
    void BPA148_leadershipSeesAllTheProjectsWithTheirStageAndHealth() {
        JsonNode rows = ok("leadership", LIST).path("rows");

        assertThat(rows).as("120 projects of the prototype and the 3 of the BPA-139 demo").hasSize(123);
        List<String> live = new ArrayList<>();
        int inProgress = 0;
        for (JsonNode p : rows) {
            assertThat(p.path("name").asText()).as(p.path("projectRef").asText()).isNotBlank();
            assertThat(p.path("health").asText()).isIn("On plan", "Behind plan", "No plan data", "On track", "Slightly behind", "Not started");
            if (p.path("projectRef").asText().startsWith("FC-") && "In Progress".equals(p.path("stage").asText())) {
                inProgress++;
            }
            if (p.path("live").asBoolean()) {
                live.add(p.path("projectRef").asText());
                assertThat(p.path("workpacks").asInt()).as(p.path("projectRef").asText() + " Work Packs In Progress and Completed").isPositive();
                assertThat(p.path("estimatedHours").asDouble()).isPositive();
                assertThat(p.path("earnedPct").asDouble()).as("a Locked week exists, so the earned figure is there").isPositive();
            } else {
                assertThat(p.has("workpacks")).as("a project that is not live has its identity only").isFalse();
            }
        }
        assertThat(inProgress).isEqualTo(72);
        assertThat(live).as("the 72 of the prototype and PRJ-139 and PRJ-140 of the BPA-139 demo").hasSize(74);
    }

    @Test
    void BPA148_everyPersonaDashboardHasDataForItsSections() {
        for (String persona : ALL_PERSONAS) {
            JsonNode work = ok(persona, "/api/v1/me/dashboard/work");
            int waiting = 0;
            for (JsonNode column : work.path("statuses")) {
                waiting += column.path("count").asInt();
            }
            assertThat(waiting).as(persona + ": Work Packs by status").isGreaterThan(500);
        }
        for (String persona : MAN_GROUPS) {
            JsonNode man = ok(persona, "/api/v1/me/dashboard/man-hours?" + RANGE);
            assertThat(man.path("workpacks").asInt()).as(persona + ": counted Work Packs").isGreaterThan(500);
            assertThat(man.path("estimatedHours").asDouble()).as(persona + ": estimated hours").isPositive();
            assertThat(man.path("actualHours").asDouble()).as(persona + ": approved hours of the week").isPositive();
            assertThat(man.path("earnedHours").asDouble()).as(persona + ": earned hours at the last Locked week").isPositive();
            assertThat(man.path("planHours").asDouble()).as(persona + ": plan hours").isPositive();
            assertThat(man.path("phases")).as(persona + ": by phase").isNotEmpty();
        }
        for (String persona : MANPOWER_GROUPS) {
            JsonNode manpower = ok(persona, "/api/v1/me/dashboard/manpower?" + RANGE);
            assertThat(manpower.path("workers").asInt()).as(persona + ": Workers").isGreaterThan(1000);
            assertThat(manpower.path("directHire").asInt()).isPositive();
            assertThat(manpower.path("rental").asInt()).isPositive();
            assertThat(manpower.path("onLeave").asInt()).as(persona + ": on leave").isPositive();
            assertThat(manpower.path("positions")).as(persona + ": by Position (the seven of the prototype, and the roles of the older seeds)").hasSizeGreaterThanOrEqualTo(7);
        }
        for (String persona : SHEET_GROUPS) {
            assertThat(ok(persona, "/api/v1/me/dashboard/time-sheets?" + RANGE).path("rows")).as(persona + ": time sheet lines of the week").isNotEmpty();
        }
    }

    @Test
    void BPA148_theProjectPageOfALiveProjectIsFilled() {
        String ref = null;
        for (JsonNode p : ok("leadership", LIST).path("rows")) {
            if (p.path("projectRef").asText().startsWith("FC-") && p.path("live").asBoolean()) {
                ref = p.path("projectRef").asText();
                break;
            }
        }
        assertThat(ref).as("a live project of the prototype").isNotNull();

        JsonNode page = ok("leadership", LIST + "/" + ref);

        assertThat(page.has("totals")).as("the totals need a Locked week").isTrue();
        assertThat(page.path("facilities")).as("2 facilities").hasSize(2);
        assertThat(page.path("workpacks")).as("its Work Packs").isNotEmpty();
        assertThat(page.path("cbs")).as("its own CBS lines (ASSUMPTION: project-specific codes)").isNotEmpty();
        assertThat(page.path("weeklyProgress")).as("weekly progress").isNotEmpty();
    }

    @Test
    void BPA148_everyPersonaHasEveryProjectAndTheAssignmentIsRepeatable() {
        int projects = jdbc.queryForObject("SELECT count(*) FROM bpa.project_info", Integer.class);
        for (String persona : ALL_PERSONAS) {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.user_project WHERE username = ?", Integer.class, persona)).as(persona).isEqualTo(projects);
        }
        assertThat(new DemoProjectAssignment(jdbc).assign()).as("run again, no row is added").isZero();
    }
}
