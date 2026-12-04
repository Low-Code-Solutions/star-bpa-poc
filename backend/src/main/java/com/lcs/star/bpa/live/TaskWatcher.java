package com.lcs.star.bpa.live;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lcs.star.bpa.adapter.CamundaTaskClient;
import com.lcs.star.bpa.adapter.CamundaTaskClient.UserTask;
import com.lcs.star.bpa.task.TaskAllowList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tells the open streams of a group that a task was created for it (BPA-147 checkpoint 2; plan section 3, CP0 result in section 11.1). Camunda cannot push (no BPMN change, no exporter), so the
 * backend polls: every {@code bpa.stream.poll-ms} (default 2 s, ASSUMPTION; the search shows a task about 0.8 s after it is created, worst 1.1 s) it reads the open tasks of each group that has
 * an open stream, with ONE search per group (the call proved at checkpoint 0), and compares them with the keys it knew. **It diffs by task key, never by time**: a task that appears late behind a newer
 * one is still new. A group is "primed" when its first stream opens (its open tasks become the known keys without an event), so a task that was already open is not pushed. Only the tasks the portal
 * serves (the allow-listed elements) count. If the engine cannot be read the poll is skipped and one WARN is logged per outage. One backend instance holds the keys (POC).
 */
@Component
public class TaskWatcher {

    private static final Logger LOG = LoggerFactory.getLogger(TaskWatcher.class);

    private final CamundaTaskClient camunda;
    private final TaskAllowList allowList;
    private final StreamRegistry streams;
    private final ObjectMapper json;
    private final Map<String, Set<String>> known = new HashMap<>();
    private boolean down;

    public TaskWatcher(CamundaTaskClient camunda, TaskAllowList allowList, StreamRegistry streams, ObjectMapper json, @Value("${bpa.stream.poll-ms:2000}") long pollMs) {
        this.camunda = camunda;
        this.allowList = allowList;
        this.streams = streams;
        this.json = json;
        LOG.info("Task watcher polls every {} ms", pollMs);
    }

    /** Makes the open tasks of these groups the known ones, for groups not watched yet; called when a stream opens. An engine failure is not an error here: the next poll primes the group. */
    public synchronized void prime(Set<String> groups) {
        for (String group : groups) {
            if (!known.containsKey(group)) {
                try {
                    known.put(group, keysOf(open(group)));
                } catch (RuntimeException e) {
                    LOG.debug("Group {} not primed: {}", group, e.getMessage());
                }
            }
        }
    }

    @Scheduled(fixedDelayString = "${bpa.stream.poll-ms:2000}")
    synchronized void poll() {
        Set<String> groups = streams.connectedGroups();
        known.keySet().retainAll(groups); // a group nobody listens to any more is forgotten, and primed again when someone connects
        if (groups.isEmpty()) {
            return;
        }
        try {
            for (String group : groups) {
                List<UserTask> now = open(group);
                Set<String> before = known.get(group);
                if (before != null) {
                    for (UserTask task : now) {
                        if (!before.contains(task.key())) {
                            publish(group, task);
                        }
                    }
                }
                known.put(group, keysOf(now));
            }
            if (down) {
                LOG.info("The task watcher can read the process engine again");
                down = false;
            }
        } catch (RuntimeException e) {
            if (!down) {
                LOG.warn("The task watcher cannot read the process engine; it keeps trying: {}", e.getMessage());
                down = true;
            }
        }
    }

    private List<UserTask> open(String group) {
        return camunda.searchOpenOfGroup(group).stream().filter(t -> allowList.forElement(t.elementId()).isPresent()).toList();
    }

    private static Set<String> keysOf(List<UserTask> tasks) {
        Set<String> keys = new HashSet<>();
        tasks.forEach(t -> keys.add(t.key()));
        return keys;
    }

    private void publish(String group, UserTask task) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("key", task.key());
        data.put("name", task.name());
        data.put("elementId", task.elementId());
        data.put("creationDate", task.creationDate() == null ? null : task.creationDate().toInstant().toString());
        String text;
        try {
            text = json.writeValueAsString(data);
        } catch (JsonProcessingException e) {
            LOG.warn("A task event could not be written: {}", e.getMessage());
            return;
        }
        for (String user : streams.usersInGroup(group)) {
            streams.send(user, "task-created", task.key(), text);
        }
    }
}
