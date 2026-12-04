package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.lcs.star.bpa.CamundaRest.Reply;
import com.lcs.star.bpa.api.SseReader;
import com.lcs.star.bpa.api.TestBrowser;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.function.IntPredicate;
import org.junit.jupiter.api.AfterEach;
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
 * BPA-147 checkpoint 2 (plan section 6, "Live and bell"), the task half, against the real engine (the integration Camunda, as {@code DashboardCamundaSpikeTest}): a task created for a group raises the bell
 * of that group's users only, drops out once it is no longer open, a "seen" marker brings the count to zero and works strictly (a task created at the marker is not new, one millisecond later is), and a live
 * {@code task-created} event reaches the open streams of that group and of no other. The poller runs every 300 ms here (the default is 2 s, an ASSUMPTION of the plan after the CP0 measurement: the
 * search shows a task about 0.8 s after it is created, worst 1.1 s). Instances are started straight at the user task (no workers: camunda.client.enabled=false). Built on the Build Lead's decision,
 * without the Product Owner's approval.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {"camunda.client.enabled=false", "bpa.stream.poll-ms=300"})
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class BellTaskApiTest {

    static final String PROCESS = "Process_PPC_WorkPackAssignment";
    static final String PLANNER = "production-planner"; // candidate group of UserTask_ScheduleWorkPack
    static final String ENGINEER = "project-engineer"; // candidate group of UserTask_SignOffRelease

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
    private final List<SseReader> streams = new ArrayList<>();

    @BeforeEach
    void background() {
        CamundaSteps.cancelInstancesWaitingAt("UserTask_ScheduleWorkPack");
        CamundaSteps.cancelInstancesWaitingAt("UserTask_SignOffRelease");
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc);
        jdbc.update("DELETE FROM bpa.bell_state");
        flow = new AssignmentFlow(port, jdbc);
    }

    @AfterEach
    void cleanUp() {
        streams.forEach(SseReader::close);
        CamundaSteps.cancelInstancesWaitingAt("UserTask_ScheduleWorkPack");
        CamundaSteps.cancelInstancesWaitingAt("UserTask_SignOffRelease");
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

    private JsonNode bell(TestBrowser browser) {
        HttpResponse<String> response = browser.get("/api/v1/me/bell");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return json(response.body());
    }

    /** The bell's task count once it satisfies the condition (the search is eventually consistent, BPA-25), or the last count. */
    private int tasksAfter(TestBrowser browser, IntPredicate done) throws InterruptedException {
        long until = System.nanoTime() + Duration.ofSeconds(20).toNanos();
        int last;
        do {
            last = bell(browser).path("tasks").asInt();
            if (done.test(last)) {
                return last;
            }
            Thread.sleep(250);
        } while (System.nanoTime() < until);
        return last;
    }

    private SseReader stream(TestBrowser browser) {
        HttpResponse<java.io.InputStream> response = browser.openStream("/api/v1/me/stream");
        assertThat(response.statusCode()).isEqualTo(200);
        SseReader reader = new SseReader(response.body());
        streams.add(reader);
        return reader;
    }

    // --- the bell counts tasks --------------------------------------------------------------------------------------------

    @Test
    void BPA147_aTaskCreatedForOneGroupRaisesTheBellOfThatGroupOnly() throws InterruptedException {
        TestBrowser planner = flow.loggedInAs(PLANNER);
        TestBrowser engineer = flow.loggedInAs(ENGINEER);
        assertThat(bell(planner).path("tasks").asInt()).as("the first use sets the baseline").isZero();
        assertThat(bell(engineer).path("tasks").asInt()).isZero();

        start("UserTask_ScheduleWorkPack");

        assertThat(tasksAfter(planner, n -> n == 1)).as("the planner's group has the task").isEqualTo(1);
        assertThat(bell(engineer).path("tasks").asInt()).as("another group's bell does not move").isZero();
        JsonNode item = bell(planner).path("items").get(0);
        assertThat(item.path("kind").asText()).isEqualTo("Task");
        assertThat(item.path("title").asText()).isEqualTo("Schedule Work Pack");
        assertThat(item.path("workpackNumber").asText()).isEqualTo("WP-000457");
        assertThat(item.path("key").asText()).isNotBlank();
        assertThat(bell(planner).path("total").asInt()).isEqualTo(1);
    }

    @Test
    void BPA147_aTaskThatWasOpenBeforeTheFirstBellUseIsNotNew() throws InterruptedException {
        start("UserTask_ScheduleWorkPack");
        TestBrowser planner = flow.loggedInAs(PLANNER);

        assertThat(tasksAfter(planner, n -> n > 0)).as("an open task from before the baseline").isZero();
    }

    @Test
    void BPA147_tasksSeenBringsTheCountToZeroAndALaterTaskCountsAgain() throws InterruptedException {
        TestBrowser planner = flow.loggedInAs(PLANNER);
        bell(planner);
        start("UserTask_ScheduleWorkPack");
        assertThat(tasksAfter(planner, n -> n == 1)).isEqualTo(1);

        assertThat(planner.post("/api/v1/me/bell/tasks-seen", "{}").statusCode()).isEqualTo(204);
        assertThat(bell(planner).path("tasks").asInt()).isZero();

        Thread.sleep(20); // the marker is strict: a task created after it, even a little, is new
        start("UserTask_ScheduleWorkPack");
        assertThat(tasksAfter(planner, n -> n == 1)).isEqualTo(1);
    }

    @Test
    void BPA147_aTaskThatIsNoLongerOpenIsNotCounted() throws InterruptedException {
        TestBrowser planner = flow.loggedInAs(PLANNER);
        bell(planner);
        String instance = start("UserTask_ScheduleWorkPack");
        assertThat(tasksAfter(planner, n -> n == 1)).isEqualTo(1);

        IntegrationApp.admin.post("/v2/process-instances/" + instance + "/cancellation", Map.of());

        assertThat(tasksAfter(planner, n -> n == 0)).as("a task that is gone is not waiting").isZero();
    }

    @Test
    void BPA147_aTaskCreatedExactlyAtTheSeenMarkerIsNotNewAndOneMillisecondLaterIs() throws InterruptedException {
        TestBrowser planner = flow.loggedInAs(PLANNER);
        bell(planner);
        String instance = start("UserTask_ScheduleWorkPack");
        assertThat(tasksAfter(planner, n -> n == 1)).isEqualTo(1);
        JsonNode task = IntegrationApp.admin.post("/v2/user-tasks/search", Map.of("filter", Map.of("processInstanceKey", instance, "state", "CREATED"))).body().path("items").get(0);
        OffsetDateTime created = OffsetDateTime.parse(task.path("creationDate").asText());

        jdbc.update("UPDATE bpa.bell_state SET tasks_seen_at = ? WHERE username = ?", java.sql.Timestamp.from(created.toInstant()), PLANNER);
        assertThat(bell(planner).path("tasks").asInt()).as("created exactly at the marker").isZero();

        jdbc.update("UPDATE bpa.bell_state SET tasks_seen_at = ? WHERE username = ?", java.sql.Timestamp.from(created.toInstant().minusMillis(1)), PLANNER);
        assertThat(bell(planner).path("tasks").asInt()).as("one millisecond after the marker").isEqualTo(1);
    }

    // --- live ---------------------------------------------------------------------------------------------------------------

    @Test
    void BPA147_aTaskCreatedForAGroupReachesTheOpenStreamsOfThatGroupAndOfNoOtherGroup() {
        SseReader planner = stream(flow.loggedInAs(PLANNER));
        SseReader engineer = stream(flow.loggedInAs(ENGINEER));

        start("UserTask_ScheduleWorkPack");

        SseReader.Event event = planner.next("task-created", 15_000);
        assertThat(event).as("the planner's stream").isNotNull();
        JsonNode data = json(event.data());
        assertThat(data.path("elementId").asText()).isEqualTo("UserTask_ScheduleWorkPack");
        assertThat(data.path("name").asText()).isEqualTo("Schedule Work Pack");
        assertThat(data.path("key").asText()).isNotBlank();
        assertThat(data.path("creationDate").asText()).isNotBlank();
        assertThat(engineer.next("task-created", 2500)).as("the project engineer's stream gets nothing for a planner's task").isNull();
    }

    @Test
    void BPA147_aTaskThatWasOpenWhenTheStreamOpenedIsNotPushed() {
        start("UserTask_ScheduleWorkPack");
        SseReader planner = stream(flow.loggedInAs(PLANNER));

        assertThat(planner.next("task-created", 3000)).as("an existing task is not new").isNull();
    }

    @Test
    void BPA147_twoTasksCreatedTogetherAreBothPushed() {
        SseReader planner = stream(flow.loggedInAs(PLANNER));

        CompletableFuture<String> one = CompletableFuture.supplyAsync(() -> start("UserTask_ScheduleWorkPack"));
        CompletableFuture<String> two = CompletableFuture.supplyAsync(() -> start("UserTask_ScheduleWorkPack"));
        one.join();
        two.join();

        Set<String> keys = new HashSet<>();
        for (int i = 0; i < 2; i++) {
            SseReader.Event event = planner.next("task-created", 15_000);
            assertThat(event).as("event " + (i + 1)).isNotNull();
            keys.add(json(event.data()).path("key").asText());
        }
        assertThat(keys).as("two different tasks").hasSize(2);
    }
}
