package com.lcs.star.bpa.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * chat_thread, chat_message and chat_read_marker (data model section 14; V11; BPA-147 checkpoint 1): chat between portal users, in a Work Pack thread or directly. POC database: no STAR
 * system holds chat. One {@code audit_log} row per business column of a new thread, a new message and a moved read marker (D64); the message body is never copied into the audit log
 * (plan question Q6, ASSUMPTION). The writes take part in the caller's transaction ({@code ChatService}). A send is idempotent per sender and {@code client_ref} (S7).
 */
@Repository
public class ChatRepository {

    /** One message as stored; {@code threadId} and {@code seq} place it. */
    public record Message(UUID id, UUID threadId, long seq, String sender, String body, Instant sentAt) {
    }

    /** One thread; a WorkPack thread has the Work Pack's number and project, a Direct thread has the two users (user_a is the smaller in byte order). */
    public record ChatThread(UUID id, String kind, String workpackNumber, String projectRef, String userA, String userB) {
    }

    /** A thread of one user with its last message and the user's unread count. */
    public record Summary(UUID id, String kind, String workpackNumber, String peer, Instant lastMessageAt, String lastBody, int unread) {
    }

    /** The result of a send: the message, and whether this call stored it (false: the same client_ref was sent before). */
    public record Sent(Message message, boolean created) {
    }

    private final JdbcTemplate jdbc;

    public ChatRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // --- threads ----------------------------------------------------------------------------------------------------------

    public Optional<ChatThread> thread(UUID id) {
        return jdbc.query(THREAD + " WHERE t.id = ?", (rs, n) -> thread(rs), id).stream().findFirst();
    }

    public Optional<ChatThread> workPackThread(UUID workpackId) {
        return jdbc.query(THREAD + " WHERE t.workpack_id = ?", (rs, n) -> thread(rs), workpackId).stream().findFirst();
    }

    public Optional<ChatThread> directThread(String userA, String userB) {
        return jdbc.query(THREAD + " WHERE t.kind = 'Direct' AND t.user_a = ? AND t.user_b = ?", (rs, n) -> thread(rs), userA, userB).stream().findFirst();
    }

    /** The Work Pack's thread, created by the caller when there is none yet. */
    public UUID ensureWorkPackThread(UUID workpackId, String creator, Instant at) {
        Timestamp when = Timestamp.from(at);
        List<UUID> made = jdbc.queryForList("""
                INSERT INTO bpa.chat_thread (kind, workpack_id, created_at, created_by, updated_at, updated_by) VALUES ('WorkPack', ?, ?, ?, ?, ?)
                ON CONFLICT (workpack_id) WHERE kind = 'WorkPack' DO NOTHING RETURNING id""", UUID.class, workpackId, when, creator, when, creator);
        if (made.isEmpty()) {
            return workPackThread(workpackId).orElseThrow().id();
        }
        audit("chat_thread", made.get(0), "kind", null, "WorkPack", creator, when);
        audit("chat_thread", made.get(0), "workpack_id", null, workpackId.toString(), creator, when);
        return made.get(0);
    }

    /** The thread of the two users (given in byte order), created by the caller when there is none yet. */
    public UUID ensureDirectThread(String userA, String userB, String creator, Instant at) {
        Timestamp when = Timestamp.from(at);
        List<UUID> made = jdbc.queryForList("""
                INSERT INTO bpa.chat_thread (kind, user_a, user_b, created_at, created_by, updated_at, updated_by) VALUES ('Direct', ?, ?, ?, ?, ?, ?)
                ON CONFLICT (user_a, user_b) WHERE kind = 'Direct' DO NOTHING RETURNING id""", UUID.class, userA, userB, when, creator, when, creator);
        if (made.isEmpty()) {
            return directThread(userA, userB).orElseThrow().id();
        }
        audit("chat_thread", made.get(0), "kind", null, "Direct", creator, when);
        audit("chat_thread", made.get(0), "user_a", null, userA, creator, when);
        audit("chat_thread", made.get(0), "user_b", null, userB, creator, when);
        return made.get(0);
    }

    // --- messages ---------------------------------------------------------------------------------------------------------

    /**
     * Stores the message, or answers the one this sender already stored under the same client_ref. The sender's name is {@code created_by} and the audit user; {@code sentAt} comes from the
     * injected clock. The body is stored verbatim.
     */
    public Sent send(UUID threadId, String sender, String body, UUID clientRef, Instant sentAt) {
        Timestamp when = Timestamp.from(sentAt);
        List<Message> made = jdbc.query("""
                INSERT INTO bpa.chat_message (thread_id, sender_username, body, client_ref, sent_at, created_at, created_by, updated_at, updated_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (sender_username, client_ref) WHERE client_ref IS NOT NULL DO NOTHING
                RETURNING id, thread_id, seq, sender_username, body, sent_at""",
                (rs, n) -> message(rs), threadId, sender, body, clientRef, when, when, sender, when, sender);
        if (made.isEmpty()) {
            return new Sent(jdbc.query(MESSAGE + " WHERE m.sender_username = ? AND m.client_ref = ?", (rs, n) -> message(rs), sender, clientRef).get(0), false);
        }
        Message message = made.get(0);
        audit("chat_message", message.id(), "thread_id", null, threadId.toString(), sender, when);
        audit("chat_message", message.id(), "sender_username", null, sender, sender, when);
        audit("chat_message", message.id(), "sent_at", null, sentAt.toString(), sender, when);
        if (clientRef != null) {
            audit("chat_message", message.id(), "client_ref", null, clientRef.toString(), sender, when);
        }
        return new Sent(message, true);
    }

    /** The messages of a thread with a larger seq than {@code afterSeq}, oldest first, at most {@code limit}. */
    public List<Message> messages(UUID threadId, long afterSeq, int limit) {
        return jdbc.query(MESSAGE + " WHERE m.thread_id = ? AND m.seq > ? ORDER BY m.seq LIMIT ?", (rs, n) -> message(rs), threadId, afterSeq, limit);
    }

    public long lastSeq(UUID threadId) {
        Long last = jdbc.queryForObject("SELECT max(seq) FROM bpa.chat_message WHERE thread_id = ?", Long.class, threadId);
        return last == null ? 0 : last;
    }

    // --- threads of one user, with unread ---------------------------------------------------------------------------------

    /**
     * The user's threads, newest message first: the Direct threads the user is in and the WorkPack threads of the given projects, each with at least one message. Unread is the number of
     * messages by OTHERS above the user's read marker (no marker is 0).
     */
    public List<Summary> threadsOf(String username, List<String> projectRefs) {
        List<Object> args = new ArrayList<>();
        StringBuilder sql = new StringBuilder("""
                SELECT t.id, t.kind, w.workpack_number,
                       CASE WHEN t.user_a = ? THEN t.user_b ELSE t.user_a END AS peer,
                       last.sent_at, last.body,
                       (SELECT count(*) FROM bpa.chat_message m WHERE m.thread_id = t.id AND m.sender_username <> ?
                          AND m.seq > COALESCE((SELECT r.last_read_seq FROM bpa.chat_read_marker r WHERE r.thread_id = t.id AND r.username = ?), 0)) AS unread
                FROM bpa.chat_thread t
                LEFT JOIN bpa.workpack w ON w.id = t.workpack_id
                LEFT JOIN bpa.activity a ON a.activity_ref = w.activity_ref
                LEFT JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref
                JOIN LATERAL (SELECT m.sent_at, m.body FROM bpa.chat_message m WHERE m.thread_id = t.id ORDER BY m.seq DESC LIMIT 1) last ON true
                WHERE (t.kind = 'Direct' AND (t.user_a = ? OR t.user_b = ?))
                """);
        args.add(username);
        args.add(username);
        args.add(username);
        args.add(username);
        args.add(username);
        if (!projectRefs.isEmpty()) {
            sql.append(" OR (t.kind = 'WorkPack' AND b.project_ref IN (").append(String.join(",", Collections.nCopies(projectRefs.size(), "?"))).append("))");
            args.addAll(projectRefs);
        }
        sql.append(" ORDER BY last.sent_at DESC, t.id");
        return jdbc.query(sql.toString(), (rs, n) -> new Summary(rs.getObject("id", UUID.class), rs.getString("kind"), rs.getString("workpack_number"), rs.getString("peer"),
                rs.getTimestamp("sent_at").toInstant(), rs.getString("body"), rs.getInt("unread")), args.toArray());
    }

    /** One unread message of a user, with where it was sent (a Work Pack thread or a direct one) for the bell's list. */
    public record Unread(UUID threadId, String kind, String workpackNumber, String sender, String body, Instant sentAt) {
    }

    /** The number of unread messages of the user since the baseline, and the newest {@code limit} of them. */
    public record UnreadSummary(int count, List<Unread> newest) {
    }

    /**
     * The messages BY OTHERS above the user's read marker in the threads the user may read (Direct threads they are in, WorkPack threads of the given projects), sent strictly after
     * {@code baseline}: the bell's chat count (BPA-147; the baseline is the user's first bell use, so older messages are not new).
     */
    public UnreadSummary unreadSince(String username, List<String> projectRefs, Instant baseline, int limit) {
        List<Object> args = new ArrayList<>();
        StringBuilder from = new StringBuilder("""
                FROM bpa.chat_message m
                JOIN bpa.chat_thread t ON t.id = m.thread_id
                LEFT JOIN bpa.workpack w ON w.id = t.workpack_id
                LEFT JOIN bpa.activity a ON a.activity_ref = w.activity_ref
                LEFT JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref
                WHERE m.sender_username <> ? AND m.sent_at > ?
                  AND m.seq > COALESCE((SELECT r.last_read_seq FROM bpa.chat_read_marker r WHERE r.thread_id = t.id AND r.username = ?), 0)
                  AND ((t.kind = 'Direct' AND (t.user_a = ? OR t.user_b = ?))
                """);
        args.add(username);
        args.add(Timestamp.from(baseline));
        args.add(username);
        args.add(username);
        args.add(username);
        if (!projectRefs.isEmpty()) {
            from.append(" OR (t.kind = 'WorkPack' AND b.project_ref IN (").append(String.join(",", Collections.nCopies(projectRefs.size(), "?"))).append("))");
            args.addAll(projectRefs);
        }
        from.append(")");
        Integer count = jdbc.queryForObject("SELECT count(*) " + from, Integer.class, args.toArray());
        List<Object> listArgs = new ArrayList<>(args);
        listArgs.add(limit);
        List<Unread> newest = jdbc.query("SELECT t.id, t.kind, w.workpack_number, m.sender_username, m.body, m.sent_at " + from + " ORDER BY m.seq DESC LIMIT ?",
                (rs, n) -> new Unread(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getTimestamp(6).toInstant()), listArgs.toArray());
        return new UnreadSummary(count == null ? 0 : count, newest);
    }

    // --- read markers -----------------------------------------------------------------------------------------------------

    /** Moves the user's marker up to {@code seq}; never lowers it (a lower value changes nothing). */
    public void markRead(UUID threadId, String username, long seq, Instant at) {
        Timestamp when = Timestamp.from(at);
        List<Long> before = jdbc.queryForList("SELECT last_read_seq FROM bpa.chat_read_marker WHERE thread_id = ? AND username = ?", Long.class, threadId, username);
        if (before.isEmpty()) {
            jdbc.update("""
                    INSERT INTO bpa.chat_read_marker (thread_id, username, last_read_seq, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    threadId, username, seq, when, username, when, username);
            audit("chat_read_marker", threadId, "last_read_seq", null, Long.toString(seq), username, when);
        } else if (seq > before.get(0)) {
            jdbc.update("UPDATE bpa.chat_read_marker SET last_read_seq = ?, updated_at = ?, updated_by = ? WHERE thread_id = ? AND username = ?", seq, when, username, threadId, username);
            audit("chat_read_marker", threadId, "last_read_seq", Long.toString(before.get(0)), Long.toString(seq), username, when);
        }
    }

    // --- internals --------------------------------------------------------------------------------------------------------

    private static final String THREAD = """
            SELECT t.id, t.kind, w.workpack_number, b.project_ref, t.user_a, t.user_b
            FROM bpa.chat_thread t
            LEFT JOIN bpa.workpack w ON w.id = t.workpack_id
            LEFT JOIN bpa.activity a ON a.activity_ref = w.activity_ref
            LEFT JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref""";

    private static final String MESSAGE = "SELECT m.id, m.thread_id, m.seq, m.sender_username, m.body, m.sent_at FROM bpa.chat_message m";

    private static ChatThread thread(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new ChatThread(rs.getObject("id", UUID.class), rs.getString("kind"), rs.getString("workpack_number"), rs.getString("project_ref"), rs.getString("user_a"), rs.getString("user_b"));
    }

    private static Message message(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Message(rs.getObject("id", UUID.class), rs.getObject("thread_id", UUID.class), rs.getLong("seq"), rs.getString("sender_username"), rs.getString("body"),
                rs.getTimestamp("sent_at").toInstant());
    }

    private void audit(String table, UUID recordId, String column, String oldValue, String newValue, String username, Timestamp when) {
        jdbc.update("""
                INSERT INTO bpa.audit_log (table_name, record_id, column_name, old_value, new_value, username, changed_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)""", table, recordId, column, oldValue, newValue, username, when);
    }
}
