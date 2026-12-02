package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.lcs.star.bpa.CamundaRest.Reply;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-140, the Camunda spike (plan section 4, the BPA-25 rule): the open user tasks of the Epic 1 process are counted by element and scoped to the user's projects through the
 * Work Pack's own {@code process_instance_key}, with no per-task variable call. Instances are started at the user tasks like {@code TaskApiTest} (no workers: camunda.client.enabled=false).
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "camunda.client.enabled=false")
@Testcontainers
class DashboardCamundaSpikeTest {

    static final String PROCESS = "Process_PPC_WorkPackAssignment";

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

    @DynamicPropertySource
    static void camunda(DynamicPropertyRegistry registry) {
        IntegrationApp.background();
        registry.add("camunda.client.rest-address", IntegrationCamunda::restUrl);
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
        DashboardFixture f = new DashboardFixture(jdbc);
        f.reset();
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc);
        flow = new AssignmentFlow(port, jdbc);
    }

    private String start(String elementId) {
        Reply started = IntegrationApp.admin.post("/v2/process-instances", Map.of("processDefinitionId", PROCESS, "variables", Map.of("workpackNumber", "WP-000457"),
                "startInstructions", List.of(Map.of("elementId", elementId))));
        assertThat(started.status()).as("start at " + elementId + ": " + started.body()).isEqualTo(200);
        String instance = started.body().path("processInstanceKey").asText();
        IntegrationApp.admin.pollPost("/v2/user-tasks/search", Map.of("filter", Map.of("processInstanceKey", instance, "elementId", elementId, "state", "CREATED")),
                r -> r.body().path("items").size() == 1);
        return instance;
    }

    private static JsonNode card(JsonNode work, String task) {
        for (JsonNode c : work.path("statuses")) {
            for (JsonNode r : c.path("roles")) {
                if (task.equals(r.path("task").asText())) {
                    return r;
                }
            }
        }
        return null;
    }

    @Test
    void BPA140_spikeOpenTasksAreCountedByElementAndScopedToMyProjects() {
        try {
            DashboardFixture f = new DashboardFixture(jdbc);
            String inPrj139 = start("UserTask_ConfirmWorkPack");
            String inPrj140 = start("UserTask_ConfirmWorkPack");
            String signOff139 = start("UserTask_SignOffRelease");
            start("UserTask_ConfirmWorkPack"); // an instance whose Work Pack is not saved yet: no project, counted for nobody
            f.workpack("WP-910001", "A-2201", "Draft", null);
            f.workpack("WP-910002", "A-2206", "Draft", null);
            f.workpack("WP-910003", "A-2201", "Draft", null);
            jdbc.update("UPDATE bpa.workpack SET process_instance_key = ? WHERE workpack_number = 'WP-910001'", Long.parseLong(inPrj139));
            jdbc.update("UPDATE bpa.workpack SET process_instance_key = ? WHERE workpack_number = 'WP-910002'", Long.parseLong(inPrj140));
            jdbc.update("UPDATE bpa.workpack SET process_instance_key = ? WHERE workpack_number = 'WP-910003'", Long.parseLong(signOff139));
            String range = "?from=2026-11-13&to=2026-11-19";

            JsonNode both = json(flow.loggedInAs("time-method-analyst").get("/api/v1/me/dashboard/work" + range).body());
            assertThat(card(both, "Confirm Work Pack").path("count").asInt()).as("both projects: the two saved Work Packs, not the unsaved instance").isEqualTo(2);
            assertThat(card(both, "Confirm Work Pack").path("group").asText()).isEqualTo("time-method-analyst");
            assertThat(card(both, "Confirm Work Pack").path("oldestWaitHours").asDouble()).as("creationDate is read as an instant").isGreaterThanOrEqualTo(0);
            assertThat(card(both, "Sign off release").path("count").asInt()).isEqualTo(1);
            assertThat(card(both, "Sign off release").path("group").asText()).isEqualTo("project-engineer");

            jdbc.update("DELETE FROM bpa.user_project WHERE username = 'time-method-analyst' AND project_ref = 'PRJ-140'");
            JsonNode mine = json(flow.loggedInAs("time-method-analyst").get("/api/v1/me/dashboard/work" + range).body());
            assertThat(card(mine, "Confirm Work Pack").path("count").asInt()).as("PRJ-140's Work Pack is not mine").isEqualTo(1);
            assertThat(card(mine, "Sign off release").path("count").asInt()).isEqualTo(1);
        } finally {
            CamundaSteps.cancelInstancesWaitingAt("UserTask_ConfirmWorkPack");
            CamundaSteps.cancelInstancesWaitingAt("UserTask_SignOffRelease");
        }
    }
}
