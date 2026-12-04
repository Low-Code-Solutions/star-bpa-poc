package com.lcs.star.bpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.lcs.star.bpa.CamundaRest.Reply;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/**
 * BPA-147, checkpoint 0 (the BPA-25 rule): how long after a user task is created does Camunda's search show it, and does the poller's way of finding a NEW task (a set of known task keys, or
 * a "creationDate after the last one seen" marker) miss a task. Measured on the integration Camunda (Testcontainers), never on the demo stack. Instances are started straight at the user task like
 * {@code DashboardCamundaSpikeTest}; the search is the exact one the plan's poller would run (state CREATED, one candidate group). Results go to {@code target/bpa147-spike.txt}. A measurement, not a
 * scenario and has NO timing assertion: a task not seen within 30 s is written to the report as NOT SEEN. Tagged {@code spike}, so the default test run (and CI) leaves it out; run it with
 * {@code ./mvnw -Dbpa.excluded-groups=none -Dtest=Bpa147TaskLagSpikeTest test}.
 */
@Tag("spike")
class Bpa147TaskLagSpikeTest {

    private static final String PROCESS = "Process_PPC_WorkPackAssignment";
    private static final String ELEMENT = "UserTask_ScheduleWorkPack";
    private static final String GROUP = "production-planner";
    private static final long POLL_MS = 50;
    private static final long GIVE_UP_NS = 30_000_000_000L;
    private static final StringBuilder REPORT = new StringBuilder();

    @BeforeAll
    static void background() {
        IntegrationApp.background();
    }

    @AfterAll
    static void report() throws Exception {
        CamundaSteps.cancelInstancesWaitingAt(ELEMENT);
        Files.writeString(Path.of("target", "bpa147-spike.txt"), REPORT.toString());
        System.out.println(REPORT);
    }

    private static String start() {
        Reply started = IntegrationApp.admin.post("/v2/process-instances", Map.of("processDefinitionId", PROCESS, "variables", Map.of("workpackNumber", "WP-000457"),
                "startInstructions", List.of(Map.of("elementId", ELEMENT))));
        assertThat(started.status()).as("start: " + started.body()).isEqualTo(200);
        return started.body().path("processInstanceKey").asText();
    }

    /** The poller's search: every open task of one group, newest first. */
    private static JsonNode openTasksOfGroup() {
        return IntegrationApp.admin.post("/v2/user-tasks/search", Map.of("filter", Map.of("state", "CREATED", "candidateGroup", GROUP),
                "sort", List.of(Map.of("field", "creationDate", "order", "DESC")), "page", Map.of("limit", 100))).body().path("items");
    }

    private static void pause() {
        try {
            Thread.sleep(POLL_MS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    private static String stats(String label, List<Long> ms) {
        List<Long> sorted = new ArrayList<>(ms);
        Collections.sort(sorted);
        long median = sorted.get(sorted.size() / 2);
        long p95 = sorted.get((int) Math.min(sorted.size() - 1, Math.ceil(sorted.size() * 0.95) - 1));
        return String.format("%s: n=%d min=%d ms median=%d ms p95=%d ms worst=%d ms%n", label, sorted.size(), sorted.get(0), median, p95, sorted.get(sorted.size() - 1));
    }

    @Test
    void BPA147_spikeTaskIsVisibleToTheGroupSearchHowLongAfterItIsCreated() {
        List<Long> fromCommandStart = new ArrayList<>();
        List<Long> fromCommandAnswer = new ArrayList<>();
        for (int run = 1; run <= 20; run++) {
            long t0 = System.nanoTime();
            String instance = start();
            long answered = System.nanoTime();
            long seen = -1;
            while (System.nanoTime() - t0 < GIVE_UP_NS) {
                boolean found = false;
                for (JsonNode task : openTasksOfGroup()) {
                    if (instance.equals(task.path("processInstanceKey").asText())) {
                        found = true;
                        break;
                    }
                }
                if (found) {
                    seen = System.nanoTime();
                    break;
                }
                pause();
            }
            if (seen < 0) {
                REPORT.append("run ").append(run).append(": NOT SEEN within 30 s\n");
                continue;
            }
            fromCommandStart.add((seen - t0) / 1_000_000);
            fromCommandAnswer.add((seen - answered) / 1_000_000);
        }
        REPORT.append("== Task lag, 20 runs, one instance at a time, poll every ").append(POLL_MS).append(" ms ==\n");
        if (!fromCommandStart.isEmpty()) {
            REPORT.append(stats("from the start command to the task in the group search", fromCommandStart));
            REPORT.append(stats("from the command's answer to the task in the group search", fromCommandAnswer));
        }
    }

    @Test
    void BPA147_spikeThreeTasksCreatedTogetherAreAllFoundByKeyAndSometimesMissedByATimeMarker() {
        int rounds = 15;
        int perRound = 3;
        int missedByMarker = 0;
        int missedByKeys = 0;
        int sameMillisecond = 0;
        List<Long> lastVisible = new ArrayList<>();
        Set<String> knownKeys = new HashSet<>();
        for (JsonNode task : openTasksOfGroup()) {
            knownKeys.add(task.path("userTaskKey").asText());
        }
        Instant marker = Instant.now();
        for (int round = 1; round <= rounds; round++) {
            long t0 = System.nanoTime();
            List<CompletableFuture<String>> starts = new ArrayList<>();
            for (int i = 0; i < perRound; i++) {
                starts.add(CompletableFuture.supplyAsync(Bpa147TaskLagSpikeTest::start));
            }
            Set<String> instances = new HashSet<>();
            starts.forEach(f -> instances.add(f.join()));
            // two ways of finding the new tasks, polled in the same loop for up to 10 s after the last answer
            Set<String> viaKeys = new HashSet<>();
            Set<String> viaMarker = new HashSet<>();
            Instant roundMarker = marker;
            long deadline = System.nanoTime() + 10_000_000_000L;
            long allSeenKeys = -1;
            Set<Instant> creations = new HashSet<>();
            while (System.nanoTime() < deadline) {
                JsonNode tasks = openTasksOfGroup();
                Instant newest = roundMarker;
                for (JsonNode task : tasks) {
                    String key = task.path("userTaskKey").asText();
                    String instance = task.path("processInstanceKey").asText();
                    Instant created = Instant.parse(task.path("creationDate").asText());
                    if (instances.contains(instance)) {
                        if (knownKeys.add(key) || viaKeys.contains(instance)) {
                            viaKeys.add(instance);
                        }
                        creations.add(created);
                        if (created.isAfter(roundMarker)) {
                            viaMarker.add(instance);
                        }
                        if (created.isAfter(newest)) {
                            newest = created;
                        }
                    }
                }
                // a marker poller advances its marker to the newest creation it has seen, then only asks for later ones
                if (!viaMarker.isEmpty()) {
                    roundMarker = newest.isAfter(roundMarker) ? newest : roundMarker;
                }
                if (viaKeys.size() == perRound && allSeenKeys < 0) {
                    allSeenKeys = System.nanoTime();
                }
                if (viaKeys.size() == perRound && viaMarker.size() == perRound) {
                    break;
                }
                pause();
            }
            if (viaKeys.size() < perRound) {
                missedByKeys += perRound - viaKeys.size();
            }
            if (viaMarker.size() < perRound) {
                missedByMarker += perRound - viaMarker.size();
            }
            if (creations.size() < perRound) {
                sameMillisecond += perRound - creations.size();
            }
            if (allSeenKeys > 0) {
                lastVisible.add((allSeenKeys - t0) / 1_000_000);
            }
            marker = roundMarker;
        }
        REPORT.append("== ").append(rounds).append(" rounds of ").append(perRound).append(" tasks started in parallel ==\n");
        REPORT.append("missed by a known-keys diff: ").append(missedByKeys).append(" of ").append(rounds * perRound).append('\n');
        REPORT.append("missed by a creationDate marker (later-created tasks that appeared after the marker passed them): ").append(missedByMarker).append(" of ").append(rounds * perRound).append('\n');
        REPORT.append("tasks sharing a creationDate with another task of the round: ").append(sameMillisecond).append('\n');
        if (!lastVisible.isEmpty()) {
            REPORT.append(stats("until the LAST of the three was visible", lastVisible));
        }
    }
}
