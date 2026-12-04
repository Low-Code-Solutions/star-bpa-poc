package com.lcs.star.bpa.live;

import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * The open live streams (BPA-147 checkpoint 2; plan section 3, CP0 result in section 11): one {@link SseEmitter} per open stream, kept in memory (one backend instance: POC; a restart drops
 * them and the browsers reconnect). Each stream belongs to a user and carries the user's groups. At most {@code bpa.stream.max-per-user} (default 3, ASSUMPTION) streams a user: a newer one closes
 * the oldest. Every stream ends at {@code bpa.stream.emitter-timeout-ms} (default 5 minutes), because a stream's writes do not refresh the session (measured at CP0) and an expired session must not keep
 * receiving; the browser reconnects, and a dead session answers 401. A heartbeat comment every {@code bpa.stream.heartbeat-ms} (default 20 s) keeps a proxy from cutting a quiet stream and finds closed ones.
 */
@Component
public class StreamRegistry {

    private static final Logger LOG = LoggerFactory.getLogger(StreamRegistry.class);

    /** One open stream. */
    record Subscription(String username, Set<String> groups, SseEmitter emitter) {
    }

    private final List<Subscription> subscriptions = new CopyOnWriteArrayList<>();
    private final long timeoutMs;
    private final int maxPerUser;

    public StreamRegistry(@Value("${bpa.stream.emitter-timeout-ms:300000}") long timeoutMs, @Value("${bpa.stream.max-per-user:3}") int maxPerUser) {
        this.timeoutMs = timeoutMs;
        this.maxPerUser = maxPerUser;
    }

    /** Opens a stream for the user; the oldest stream of the user is closed when it would be one too many. */
    public SseEmitter open(String username, Set<String> groups) {
        SseEmitter emitter = new SseEmitter(timeoutMs);
        Subscription subscription = new Subscription(username, Set.copyOf(groups), emitter);
        Runnable forget = () -> subscriptions.remove(subscription);
        emitter.onCompletion(forget);
        emitter.onTimeout(() -> {
            forget.run();
            emitter.complete();
        });
        emitter.onError(e -> forget.run());
        List<Subscription> mine = new ArrayList<>(subscriptions.stream().filter(s -> s.username().equals(username)).toList());
        subscriptions.add(subscription);
        for (int i = 0; i <= mine.size() - maxPerUser; i++) {
            Subscription oldest = mine.get(i);
            subscriptions.remove(oldest);
            oldest.emitter().complete();
        }
        return emitter;
    }

    /** The users with an open stream. */
    public Set<String> connectedUsers() {
        Set<String> users = new LinkedHashSet<>();
        subscriptions.forEach(s -> users.add(s.username()));
        return users;
    }

    /** The groups of the users with an open stream. */
    public Set<String> connectedGroups() {
        Set<String> groups = new LinkedHashSet<>();
        subscriptions.forEach(s -> groups.addAll(s.groups()));
        return groups;
    }

    /** The users with an open stream whose groups include this group. */
    public Set<String> usersInGroup(String group) {
        Set<String> users = new LinkedHashSet<>();
        subscriptions.stream().filter(s -> s.groups().contains(group)).forEach(s -> users.add(s.username()));
        return users;
    }

    /** Sends one event to every open stream of the user (a closed one is dropped). {@code id} may be null. */
    public void send(String username, String name, String id, String data) {
        for (Subscription subscription : subscriptions) {
            if (!subscription.username().equals(username)) {
                continue;
            }
            try {
                SseEmitter.SseEventBuilder event = SseEmitter.event().name(name).data(data);
                if (id != null) {
                    event.id(id);
                }
                subscription.emitter().send(event);
            } catch (IOException | IllegalStateException e) {
                subscriptions.remove(subscription);
                subscription.emitter().completeWithError(e);
            }
        }
    }

    @Scheduled(fixedDelayString = "${bpa.stream.heartbeat-ms:20000}")
    void heartbeat() {
        for (Subscription subscription : subscriptions) {
            try {
                subscription.emitter().send(SseEmitter.event().comment("heartbeat"));
            } catch (IOException | IllegalStateException e) {
                subscriptions.remove(subscription);
                subscription.emitter().completeWithError(e);
            }
        }
        if (LOG.isTraceEnabled()) {
            LOG.trace("{} open streams", subscriptions.size());
        }
    }

    /** How long a stream may stay open; for tests and logs. */
    Duration timeout() {
        return Duration.ofMillis(timeoutMs);
    }
}
