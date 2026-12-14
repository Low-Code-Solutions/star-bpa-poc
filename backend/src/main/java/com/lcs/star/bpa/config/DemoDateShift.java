package com.lcs.star.bpa.config;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * BPA-148 (Ahsan, 14 Dec 2026): keeps the demo seed in step with today, so no date has to be fixed in .env. The seed files carry dates as of {@link #ANCHOR} (19 Nov 2026, a Thursday). On the demo stack (profiles
 * local and showcase) this runner moves every date and time of the seeded rows (created_by seed, seed-demo, seed-demo120) by a whole number of weeks, so weekdays and week endings stay as the seed has them:
 * {@code 7 * floor((today - ANCHOR) / 7)} days, where "today" is the injected clock's business date (so the QA clock of BPA-81 still works: it shifts the seed to that date). The shift already applied is kept in
 * bpa.demo_date_shift and only the difference is applied, so a restart on the same week changes nothing and a restart weeks later moves the seed on. The columns named month (first of a month) move by whole months
 * (one for each 30 days of shift), so they stay first-of-month. Rows made by users and by the timers (created_by anything else) are not touched. Each table is moved in two steps, far out and back, so a unique
 * key (a week ending, a work date) never meets itself half way. Display data only; discarded with the rest of the POC data.
 */
public class DemoDateShift implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(DemoDateShift.class);

    /** The date the seed files are written for. */
    public static final LocalDate ANCHOR = LocalDate.of(2026, 11, 19);

    private static final String SEEDED = "created_by IN ('seed', 'seed-demo', 'seed-demo120')";
    private static final int FAR_DAYS = 36_500;
    private static final int FAR_MONTHS = 1_200;
    private static final List<String> MONTH_COLUMNS = List.of("month", "period_month");

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final ZoneId zone;

    public DemoDateShift(JdbcTemplate jdbc, TransactionTemplate tx, Clock clock, ZoneId zone) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.clock = clock;
        this.zone = zone;
    }

    @Override
    public void run(ApplicationArguments args) {
        shiftToToday();
    }

    /** The shift, in days, the seed should carry for this business date: whole weeks, never negative. */
    public static int wanted(LocalDate today) {
        long days = ChronoUnit.DAYS.between(ANCHOR, today);
        return (int) (7 * Math.floorDiv(days, 7L));
    }

    /** Applies what is missing and returns the days moved (0 when the seed is already there). */
    public int shiftToToday() {
        jdbc.execute("CREATE TABLE IF NOT EXISTS bpa.demo_date_shift (id int PRIMARY KEY CHECK (id = 1), applied_days int NOT NULL)");
        Integer applied = jdbc.query("SELECT applied_days FROM bpa.demo_date_shift WHERE id = 1", rs -> rs.next() ? rs.getInt(1) : null);
        int from = applied == null ? 0 : applied;
        int to = Math.max(0, wanted(LocalDate.now(clock.withZone(zone))));
        int days = to - from;
        if (days == 0) {
            return 0;
        }
        int months = Math.floorDiv(to, 30) - Math.floorDiv(from, 30);
        List<Map<String, Object>> columns = jdbc.queryForList("""
                SELECT c.table_name, c.column_name, c.data_type
                FROM information_schema.columns c
                WHERE c.table_schema = 'bpa' AND c.data_type IN ('date', 'timestamp with time zone')
                  AND c.column_name NOT IN ('created_at', 'updated_at')
                  AND EXISTS (SELECT 1 FROM information_schema.columns k WHERE k.table_schema = 'bpa' AND k.table_name = c.table_name AND k.column_name = 'created_by')
                  AND c.table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = 'bpa' AND table_type = 'BASE TABLE')
                ORDER BY c.table_name, c.column_name""");
        tx.executeWithoutResult(status -> {
            columns.stream().map(r -> (String) r.get("table_name")).distinct().forEach(table -> {
                List<Map<String, Object>> mine = columns.stream().filter(r -> table.equals(r.get("table_name"))).toList();
                move(table, mine, days + FAR_DAYS, months + FAR_MONTHS);
                move(table, mine, -FAR_DAYS, -FAR_MONTHS);
            });
            jdbc.update("INSERT INTO bpa.demo_date_shift (id, applied_days) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET applied_days = EXCLUDED.applied_days", to);
        });
        LOG.warn("Demo seed dates moved by {} days (now {} days from the seed's {}), so the seed follows today's date", days, to, ANCHOR);
        return days;
    }

    private void move(String table, List<Map<String, Object>> columns, int days, int months) {
        StringBuilder set = new StringBuilder();
        for (Map<String, Object> column : columns) {
            String name = (String) column.get("column_name");
            boolean date = "date".equals(column.get("data_type"));
            String expression;
            if (MONTH_COLUMNS.contains(name)) {
                expression = date ? "(%1$s + make_interval(months => %2$d))::date" : "%1$s + make_interval(months => %2$d)";
                expression = expression.formatted(quote(name), months);
            } else {
                expression = date ? "%1$s + %2$d" : "%1$s + make_interval(days => %2$d)";
                expression = expression.formatted(quote(name), days);
            }
            set.append(set.isEmpty() ? "" : ", ").append(quote(name)).append(" = ").append(expression);
        }
        jdbc.update("UPDATE bpa." + quote(table) + " SET " + set + " WHERE " + SEEDED);
    }

    private static String quote(String identifier) {
        return '"' + identifier.replace("\"", "\"\"") + '"';
    }
}
