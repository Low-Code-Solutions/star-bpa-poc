package com.lcs.star.bpa.live;

import com.lcs.star.bpa.adapter.CamundaTaskClient;
import com.lcs.star.bpa.adapter.CamundaTaskClient.UserTask;
import com.lcs.star.bpa.persistence.BellRepository;
import com.lcs.star.bpa.persistence.BellRepository.State;
import com.lcs.star.bpa.persistence.ChatRepository;
import com.lcs.star.bpa.persistence.ChatRepository.Unread;
import com.lcs.star.bpa.persistence.ChatRepository.UnreadSummary;
import com.lcs.star.bpa.scope.ProjectScope;
import com.lcs.star.bpa.task.TaskAllowList;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The notification bell of one user (BPA-147 checkpoint 2; plan section 3.4): the NEW tasks (open tasks of any of the user's groups, of the elements the portal serves, created strictly after the
 * user's "tasks seen" moment) plus the UNREAD chat messages (by others, above the read markers, sent strictly after the user's first bell use). The drawing-revised notices are NOT on the bell (decision of
 * the Build Lead, 4 Dec 2026). The first call creates the user's state, so tasks and messages from before it are not new. The task side reads the engine and so can fail with
 * {@link CamundaTaskClient.EngineUnavailableException}. The list has at most ten items, newest first, of both kinds together.
 */
@Service
public class BellService {

    static final int ITEMS = 10;

    /** One line of the bell's list; {@code key} is the task key, {@code threadId} the chat thread. */
    public record Item(String kind, String title, String text, Instant at, String key, String threadId, String workpackNumber, String peer) {
    }

    /** The bell: the counts and the newest items. */
    public record Bell(int tasks, int messages, List<Item> items) {
    }

    private final BellRepository states;
    private final ChatRepository chat;
    private final ProjectScope scope;
    private final CamundaTaskClient camunda;
    private final TaskAllowList allowList;
    private final Clock clock;

    public BellService(BellRepository states, ChatRepository chat, ProjectScope scope, CamundaTaskClient camunda, TaskAllowList allowList, Clock clock) {
        this.states = states;
        this.chat = chat;
        this.scope = scope;
        this.camunda = camunda;
        this.allowList = allowList;
        this.clock = clock;
    }

    @Transactional
    public Bell bell(String user, Collection<String> groups) {
        State state = states.ensure(user, clock.instant());
        Map<String, UserTask> newTasks = new LinkedHashMap<>();
        for (String group : groups.stream().sorted().toList()) {
            for (UserTask task : camunda.searchOpenOfGroup(group)) {
                if (allowList.forElement(task.elementId()).isPresent() && task.creationDate() != null && task.creationDate().toInstant().isAfter(state.tasksSeenAt())) {
                    newTasks.putIfAbsent(task.key(), task);
                }
            }
        }
        UnreadSummary unread = chat.unreadSince(user, scope.projectsOf(user), state.baselineAt(), ITEMS);
        List<Item> items = new ArrayList<>();
        List<UserTask> newestTasks = newTasks.values().stream().sorted(Comparator.comparing((UserTask t) -> t.creationDate().toInstant()).reversed()).limit(ITEMS).toList();
        for (UserTask task : newestTasks) {
            items.add(new Item("Task", task.name(), null, task.creationDate().toInstant(), task.key(), null, workpackNumber(task), null));
        }
        for (Unread message : unread.newest()) {
            boolean direct = "Direct".equals(message.kind());
            items.add(new Item("Message", message.sender(), message.body().replaceAll("\\s+", " ").strip(), message.sentAt(), null, message.threadId().toString(),
                    direct ? null : message.workpackNumber(), direct ? message.sender() : null));
        }
        items.sort(Comparator.comparing(Item::at).reversed());
        return new Bell(newTasks.size(), unread.count(), items.size() > ITEMS ? items.subList(0, ITEMS) : items);
    }

    /** Moves "tasks seen" to now (opening My tasks, "Mark all as read"). */
    @Transactional
    public void markTasksSeen(String user) {
        states.markTasksSeen(user, clock.instant());
    }

    private String workpackNumber(UserTask task) {
        Object value = camunda.variables(task).get("workpackNumber");
        return value == null ? null : value.toString();
    }
}
