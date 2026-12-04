package com.lcs.star.bpa.live;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lcs.star.bpa.scope.ProjectScope;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Delivers a stored chat message to the open streams of the users who may read it (BPA-147 checkpoint 2): a direct message to the two users of the thread (the sender's other sessions get it too, the
 * peer named for each is the other user), a Work Pack message to every connected user whose projects include the Work Pack's project (ProjectScope, BPA-77), so the stream never carries a message
 * its user could not read. The event is named {@code chat-message} and its id is the message's seq; the data is JSON. After the commit only.
 */
@Component
class ChatStreamPublisher {

    private static final Logger LOG = LoggerFactory.getLogger(ChatStreamPublisher.class);
    private static final int PREVIEW = 100;

    private final StreamRegistry streams;
    private final ProjectScope scope;
    private final ObjectMapper json;

    ChatStreamPublisher(StreamRegistry streams, ProjectScope scope, ObjectMapper json) {
        this.streams = streams;
        this.scope = scope;
        this.json = json;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void deliver(ChatMessageSent sent) {
        var thread = sent.thread();
        var message = sent.message();
        for (String user : streams.connectedUsers()) {
            boolean entitled;
            String peer = null;
            if ("Direct".equals(thread.kind())) {
                entitled = user.equals(thread.userA()) || user.equals(thread.userB());
                peer = user.equals(thread.userA()) ? thread.userB() : thread.userA(); // for each user the peer is the other user of the thread
            } else {
                entitled = scope.allows(user, thread.projectRef());
            }
            if (!entitled) {
                continue;
            }
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("threadId", thread.id().toString());
            data.put("kind", thread.kind());
            if (peer != null) {
                data.put("peer", peer);
            } else {
                data.put("workpackNumber", thread.workpackNumber());
            }
            data.put("seq", message.seq());
            data.put("sender", message.sender());
            data.put("sentAt", message.sentAt().toString());
            data.put("preview", preview(message.body()));
            try {
                streams.send(user, "chat-message", Long.toString(message.seq()), json.writeValueAsString(data));
            } catch (JsonProcessingException e) {
                LOG.warn("A chat event could not be written: {}", e.getMessage());
            }
        }
    }

    /** The first 100 characters, line breaks as one space (as the thread list's preview). */
    static String preview(String body) {
        String flat = body.replaceAll("\\s+", " ").strip();
        return flat.codePointCount(0, flat.length()) <= PREVIEW ? flat : flat.substring(0, flat.offsetByCodePoints(0, PREVIEW));
    }
}
