package com.lcs.star.bpa.api;

import com.lcs.star.bpa.live.StreamRegistry;
import com.lcs.star.bpa.live.TaskWatcher;
import java.io.IOException;
import java.util.Set;
import java.util.stream.Collectors;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * {@code GET /api/v1/me/stream} (BPA-147 checkpoint 2; contract tag {@code stream}): the live stream of the session user, `text/event-stream`. It is not a generated operation (the generator cannot return
 * an emitter), so the contract documents it and this class serves it. Events: `chat-message` (id = the message seq) and `task-created` (id = the task key); a comment every 20 s is the heartbeat. The
 * stream ends at the registry's timeout and the browser reconnects (CP0: a stream does not refresh the session). A leadership-only user is 403 by LeadershipScopeFilter and no session is 401, both before
 * this method. The response is marked not to be buffered or cached (`X-Accel-Buffering: no`, `Cache-Control: no-cache`).
 */
@RestController
public class StreamController {

    private final StreamRegistry streams;
    private final TaskWatcher watcher;

    public StreamController(StreamRegistry streams, TaskWatcher watcher) {
        this.streams = streams;
        this.watcher = watcher;
    }

    @GetMapping(value = "/api/v1/me/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(HttpServletResponse response) throws IOException {
        Authentication user = SecurityContextHolder.getContext().getAuthentication();
        Set<String> groups = user.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet());
        response.setHeader("X-Accel-Buffering", "no");
        response.setHeader("Cache-Control", "no-cache");
        watcher.prime(groups); // the group's open tasks are the known ones: a task that was already open is not pushed
        SseEmitter emitter = streams.open(user.getName(), groups);
        emitter.send(SseEmitter.event().comment("open"));
        return emitter;
    }
}
