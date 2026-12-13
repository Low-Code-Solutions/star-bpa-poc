package com.lcs.star.bpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.lcs.star.bpa.config.DemoDateShift;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-148 (Ahsan, 14 Dec 2026): the demo seed follows today's date. Flyway alone with the demo seed (as DemoSeedTest does), then {@link DemoDateShift} with a fixed clock: the seeded dates move by whole weeks,
 * weekdays and first-of-month columns stay, a second run on the same week changes nothing, rows of users stay, and a later week moves only the difference.
 */
@Testcontainers
class DemoDateShiftTest {

    private static final ZoneId RIYADH = ZoneId.of("Asia/Riyadh");

    @Container
    final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

    private DataSource dataSource() {
        return new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
    }

    private JdbcTemplate migrated() {
        Flyway.configure().dataSource(dataSource()).schemas("bpa").locations("classpath:db/migration", "classpath:db/demo").load().migrate();
        return new JdbcTemplate(dataSource());
    }

    private DemoDateShift shifter(JdbcTemplate jdbc, String today) {
        Clock clock = Clock.fixed(LocalDate.parse(today).atTime(9, 0).atZone(RIYADH).toInstant(), RIYADH);
        return new DemoDateShift(jdbc, new TransactionTemplate(new DataSourceTransactionManager(dataSource())), clock, RIYADH);
    }

    @Test
    void BPA148_thePrototypeDatasetShiftsWithoutBreakingAUniqueKey() {
        Flyway.configure().dataSource(dataSource()).schemas("bpa").locations("classpath:db/migration", "classpath:db/demo", "classpath:db/demo-prototype").load().migrate();
        JdbcTemplate jdbc = new JdbcTemplate(dataSource());
        String lastLocked = "SELECT max(week_ending)::text FROM bpa.progress_period WHERE created_by = 'seed-demo120'";
        String before = jdbc.queryForObject(lastLocked, String.class);
        int lines = jdbc.queryForObject("SELECT count(*) FROM bpa.digital_timesheet_line", Integer.class);

        shifter(jdbc, "2026-12-14").shiftToToday();

        assertThat(jdbc.queryForObject(lastLocked, String.class)).isEqualTo(LocalDate.parse(before).plusDays(21).toString());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.digital_timesheet_line", Integer.class)).isEqualTo(lines);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.digital_timesheet_line WHERE work_date > date '2026-12-14'", Integer.class)).as("no booked hour in the future").isZero();
    }

    @Test
    void BPA148_theWantedShiftIsWholeWeeksFromTheSeedsAnchor() {
        assertThat(DemoDateShift.wanted(LocalDate.parse("2026-11-19"))).isZero();
        assertThat(DemoDateShift.wanted(LocalDate.parse("2026-11-25"))).isZero();
        assertThat(DemoDateShift.wanted(LocalDate.parse("2026-11-26"))).isEqualTo(7);
        assertThat(DemoDateShift.wanted(LocalDate.parse("2026-12-14"))).isEqualTo(21);
    }

    @Test
    void BPA148_seededDatesMoveByWholeWeeksAndKeepTheirWeekday() {
        JdbcTemplate jdbc = migrated();
        String before = jdbc.queryForObject("SELECT min(planned_start_date)::text FROM bpa.workpack_schedule s JOIN bpa.workpack w ON w.id = s.workpack_id WHERE w.created_by = 'seed-demo'", String.class);
        Integer weekday = jdbc.queryForObject("SELECT extract(dow FROM min(week_ending))::int FROM bpa.activity_plan_week", Integer.class);

        int moved = shifter(jdbc, "2026-12-14").shiftToToday();

        assertThat(moved).isEqualTo(21);
        assertThat(jdbc.queryForObject("SELECT min(planned_start_date)::text FROM bpa.workpack_schedule s JOIN bpa.workpack w ON w.id = s.workpack_id WHERE w.created_by = 'seed-demo'", String.class))
                .isEqualTo(LocalDate.parse(before).plusDays(21).toString());
        assertThat(jdbc.queryForObject("SELECT extract(dow FROM min(week_ending))::int FROM bpa.activity_plan_week", Integer.class)).as("weekday of a week ending").isEqualTo(weekday);
    }

    @Test
    void BPA148_aSecondRunOnTheSameWeekChangesNothingAndALaterWeekMovesTheDifference() {
        JdbcTemplate jdbc = migrated();
        String first = "SELECT min(planned_start_date)::text FROM bpa.workpack_schedule";
        shifter(jdbc, "2026-12-14").shiftToToday();
        String afterFirst = jdbc.queryForObject(first, String.class);

        assertThat(shifter(jdbc, "2026-12-15").shiftToToday()).as("same week").isZero();
        assertThat(jdbc.queryForObject(first, String.class)).isEqualTo(afterFirst);

        assertThat(shifter(jdbc, "2026-12-28").shiftToToday()).as("two weeks later").isEqualTo(14);
        assertThat(jdbc.queryForObject(first, String.class)).isEqualTo(LocalDate.parse(afterFirst).plusDays(14).toString());
        assertThat(jdbc.queryForObject("SELECT applied_days FROM bpa.demo_date_shift", Integer.class)).isEqualTo(35);
    }

    @Test
    void BPA148_rowsOfUsersAreNotMoved() {
        JdbcTemplate jdbc = migrated();
        jdbc.update("UPDATE bpa.workpack SET created_by = 'time-method-analyst' WHERE workpack_number = 'WP-900001'");
        String before = jdbc.queryForObject("SELECT completion_date::text FROM bpa.workpack WHERE workpack_number = 'WP-900001'", String.class);

        shifter(jdbc, "2026-12-14").shiftToToday();

        assertThat(jdbc.queryForObject("SELECT completion_date::text FROM bpa.workpack WHERE workpack_number = 'WP-900001'", String.class)).isEqualTo(before);
    }

    @Test
    void BPA148_theSeedsOwnDateIsLeftAloneAndFirstOfMonthColumnsStayFirstOfMonth() {
        JdbcTemplate jdbc = migrated();

        assertThat(shifter(jdbc, "2026-11-19").shiftToToday()).as("on the anchor: nothing to do").isZero();
        shifter(jdbc, "2027-01-20").shiftToToday();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.hours_month_lock WHERE extract(day FROM month) <> 1", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.cbs_actual_cost WHERE extract(day FROM period_month) <> 1", Integer.class)).isZero();
        assertThat(Instant.now()).isNotNull();
    }
}
