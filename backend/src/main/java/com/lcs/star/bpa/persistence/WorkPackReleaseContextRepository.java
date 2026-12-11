package com.lcs.star.bpa.persistence;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * BPA-148: the read behind {@code GET /api/v1/workpacks/{n}/release-context}, for the Confirm Work Pack screen: the project name, the CBS code of the activity, the revisions of the Work Pack's drawing and
 * the reservations that exist for it. Read only; every table is a seeded copy of its real SOR (D365 Document Control, D365 PPC, D365 Cost Control).
 */
@Repository
public class WorkPackReleaseContextRepository {

    private final JdbcTemplate jdbc;
    private final ZoneId zone;

    public WorkPackReleaseContextRepository(JdbcTemplate jdbc, @org.springframework.beans.factory.annotation.Value("${app.business-zone:Asia/Riyadh}") String zone) {
        this.jdbc = jdbc;
        this.zone = ZoneId.of(zone);
    }

    public record Head(String projectName, String cbsCode, String drawingRef) {
    }

    public record Revision(String revision, String status, LocalDate registeredAt, boolean countsForRelease) {
    }

    public record Reservation(String materialRef, String traceabilityNumber) {
    }

    public Head head(String workpackNumber) {
        return jdbc.query("""
                SELECT pi.name, c.cbs_code_ref, w.drawing_ref
                FROM bpa.workpack w
                JOIN bpa.activity a ON a.activity_ref = w.activity_ref
                JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref
                LEFT JOIN bpa.project_info pi ON pi.project_ref = b.project_ref
                LEFT JOIN bpa.cbs_activity c ON c.activity_ref = a.activity_ref
                WHERE w.workpack_number = ?""", (rs, n) -> new Head(rs.getString("name"), rs.getString("cbs_code_ref"), rs.getString("drawing_ref")), workpackNumber).stream().findFirst().orElse(new Head(null, null, null));
    }

    public List<Revision> revisions(String drawingRef) {
        return jdbc.query("SELECT revision, status, registered_at FROM bpa.drawing_revision WHERE drawing_ref = ? ORDER BY registered_at DESC, revision DESC", (rs, n) -> {
            String status = rs.getString("status");
            return new Revision(rs.getString("revision"), status, rs.getTimestamp("registered_at").toInstant().atZone(zone).toLocalDate(), "IFC".equals(status) || "As-Built".equals(status));
        }, drawingRef);
    }

    public List<Reservation> reservations(String drawingRef) {
        return jdbc.query("SELECT material_ref, traceability_number FROM bpa.material_reservation WHERE drawing_ref = ? ORDER BY material_ref, traceability_number",
                (rs, n) -> new Reservation(rs.getString("material_ref"), rs.getString("traceability_number")), drawingRef);
    }
}
