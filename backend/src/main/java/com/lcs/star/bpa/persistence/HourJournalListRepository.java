package com.lcs.star.bpa.persistence;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * The read behind {@code GET /api/v1/hour-journals} (BPA-148): one row per Work Pack that has a Project Hour Journal Header, with the Header's estimate and lock and the number of its Lines, in the
 * given projects (the project of the Work Pack's activity, activity to WBS to project). Read only: no audit, no write.
 */
@Repository
public class HourJournalListRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public HourJournalListRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record Row(String workpackNumber, String projectRef, BigDecimal estimatedManhours, boolean locked, int lineCount, String status) {
    }

    /** The user's projects only; an empty list gives no row. Highest Work Pack number first. */
    public List<Row> list(List<String> projects) {
        if (projects.isEmpty()) {
            return List.of();
        }
        return jdbc.query("""
                SELECT w.workpack_number, b.project_ref, h.estimated_manhours, h.locked, w.status,
                       (SELECT count(*) FROM bpa.hour_journal_line l WHERE l.header_id = h.id) AS lines
                FROM bpa.hour_journal_header h
                JOIN bpa.workpack w ON w.id = h.workpack_id
                JOIN bpa.activity a ON a.activity_ref = w.activity_ref
                JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref
                WHERE b.project_ref IN (:projects)
                ORDER BY w.workpack_number DESC""", new MapSqlParameterSource("projects", projects),
                (rs, n) -> new Row(rs.getString("workpack_number"), rs.getString("project_ref"), rs.getBigDecimal("estimated_manhours"), rs.getBoolean("locked"), rs.getInt("lines"),
                        rs.getString("status")));
    }
}
