package com.lcs.star.bpa.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * BPA-148: gives every portal user every seeded project (user_project) on the demo stack, so each persona's dashboard shows the prototype's 120 projects. Profiles local and showcase
 * only (wired in {@link PersonaSyncConfig}); runs after the persona sync, which writes app_user. SKELETON: the red tests of BPA-148 fail until the body is written.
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
        return 0;
    }
}
