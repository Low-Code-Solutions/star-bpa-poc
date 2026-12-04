package com.lcs.star.bpa.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * bell_state (data model section 14.5; V12; BPA-147 checkpoint 2): what each user has already seen on the bell. POC database. The first use of the bell creates the row with both moments at "now",
 * so tasks and messages from before it are not new. One {@code audit_log} row per business column (D64).
 */
@Repository
public class BellRepository {

    /** The user's baseline (first bell use) and the moment tasks were last seen. */
    public record State(Instant baselineAt, Instant tasksSeenAt) {
    }

    private final JdbcTemplate jdbc;

    public BellRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** The user's state; the first call creates it with {@code now} for both moments. */
    public State ensure(String username, Instant now) {
        Timestamp when = Timestamp.from(now);
        int created = jdbc.update("""
                INSERT INTO bpa.bell_state (username, baseline_at, tasks_seen_at, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (username) DO NOTHING""", username, when, when, when, username, when, username);
        if (created == 1) {
            audit(username, "baseline_at", null, now.toString(), when);
            audit(username, "tasks_seen_at", null, now.toString(), when);
        }
        return jdbc.queryForObject("SELECT baseline_at, tasks_seen_at FROM bpa.bell_state WHERE username = ?",
                (rs, n) -> new State(rs.getTimestamp(1).toInstant(), rs.getTimestamp(2).toInstant()), username);
    }

    /** Moves "tasks seen" to {@code now} (creating the state first when this is the first use). */
    public void markTasksSeen(String username, Instant now) {
        State before = ensure(username, now);
        Timestamp when = Timestamp.from(now);
        jdbc.update("UPDATE bpa.bell_state SET tasks_seen_at = ?, updated_at = ?, updated_by = ? WHERE username = ?", when, when, username, username);
        if (!before.tasksSeenAt().equals(now)) {
            audit(username, "tasks_seen_at", before.tasksSeenAt().toString(), now.toString(), when);
        }
    }

    private void audit(String username, String column, String oldValue, String newValue, Timestamp when) {
        jdbc.update("""
                INSERT INTO bpa.audit_log (table_name, record_id, column_name, old_value, new_value, username, changed_at)
                VALUES ('bell_state', gen_random_uuid(), ?, ?, ?, ?, ?)""", column, oldValue, newValue, username, when);
    }
}
