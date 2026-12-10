package com.lcs.star.bpa.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * BPA-148: gives every portal user every seeded project (user_project) on the demo stack, so each persona's dashboard shows the prototype's 120 projects. Profiles local and showcase
 * only (wired in {@link PersonaSyncConfig}); runs after the persona sync, which writes app_user. A user may see only the projects of user_project (BPA-76 to BPA-79); the persona sync assigns the two seeded demo projects, so without this the 120 projects of the prototype would be invisible.
 */
public class DemoProjectAssignment implements ApplicationRunner {

    private final JdbcTemplate jdbc;

    public DemoProjectAssignment(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        assign();
    }

    /** Idempotent: INSERT ... ON CONFLICT DO NOTHING. Returns the number of rows added. */
    public int assign() {
        return jdbc.update("""
                INSERT INTO bpa.user_project (username, project_ref, created_by, updated_by)
                SELECT u.username, i.project_ref, 'seed-demo120', 'seed-demo120' FROM bpa.app_user u CROSS JOIN bpa.project_info i
                ON CONFLICT (username, project_ref) DO NOTHING""");
    }
}
