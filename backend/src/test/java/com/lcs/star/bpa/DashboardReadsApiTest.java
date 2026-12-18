package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.lcs.star.bpa.api.TestBrowser;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-140 (S2 of BPA-138; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-140.md): the three dashboard reads {@code GET /api/v1/me/dashboard/work}, {@code /man-hours} and
 * {@code /work-pack-hours}, from the POC database, scoped to the user's projects. One test per Gherkin scenario of BPA-140 (the first six), the rest are the plan's extras. Today is
 * 2026-11-19 06:00 UTC (Asia/Riyadh 09:00); the range of the scenarios is 13 to 19 Nov 2026. The rows are written by {@link DashboardFixture}.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class DashboardReadsApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String WORK = "/api/v1/me/dashboard/work";
    static final String MAN = "/api/v1/me/dashboard/man-hours";
    static final String WPH = "/api/v1/me/dashboard/work-pack-hours";
    static final String RANGE = "from=2026-11-13&to=2026-11-19";
    static final List<String> MAN_GROUPS = List.of("time-method-analyst", "production-planner", "workpack-owner", "supervisor", "timekeeper", "production-supervisor", "ppc-team",
            "project-manager", "cost-controller");

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

    @DynamicPropertySource
    static void camunda(DynamicPropertyRegistry registry) {
        IntegrationApp.background();
        registry.add("camunda.client.rest-address", IntegrationCamunda::restUrl);
        registry.add("camunda.client.grpc-address", IntegrationCamunda::grpcUrl);
        registry.add("bpa.camunda.rest-url", IntegrationCamunda::restUrl);
        registry.add("camunda.client.auth.password", () -> IntegrationApp.servicePassword);
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AssignmentFileApiTest.TestClock clock;

    private AssignmentFlow flow;
    private DashboardFixture f;

    @BeforeEach
    void background() {
        clock.set(TODAY);
        f = new DashboardFixture(jdbc);
        f.reset();
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc); // every persona has PRJ-139 and PRJ-140 unless a test removes one
        flow = new AssignmentFlow(port, jdbc);
    }

    // --- Work Packs and hours the scenarios count --------------------------------------------------------------------------------

    /** PRJ-139: 3 Draft, 2 Released (one AwaitingFile), 5 In Progress, 1 Completed; PRJ-140: 1 Draft and 1 In Progress (to prove they are left out when the user has only PRJ-139). */
    private void workPacks() {
        for (int i = 1; i <= 3; i++) {
            f.workpack("WP-91000" + i, "A-2201", "Draft", null);
        }
        f.workpack("WP-910004", "A-2201", "Released", "AwaitingFile");
        f.workpack("WP-910005", "A-2202", "Released", "Assigned");
        f.schedule("WP-910005");
        for (int i = 6; i <= 10; i++) {
            String no = i < 10 ? "WP-91000" + i : "WP-9100" + i;
            f.workpack(no, i % 2 == 0 ? "A-2201" : "A-2202", "In Progress", "Assigned");
            f.phase(no, "Cutting", 100);
            f.phase(no, "Welding", 60);
        }
        f.workpack("WP-910011", "A-2201", "Completed", "Assigned");
        f.phase("WP-910011", "Cutting", 50);
        f.workpack("WP-910021", "A-2206", "Draft", null);
        f.workpack("WP-910022", "A-2206", "In Progress", "Assigned");
        f.phase("WP-910022", "Cutting", 200);
    }

    /** Approved lines of 40 h inside 13 to 19 Nov, and lines that must not count: another status, 12 Nov, 20 Nov, and another project. */
    private void hours() {
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-15", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-16", "Welding", 8, "Approved", null);
        f.line("WP-910007", "E1099", "2026-11-17", "Welding", 8, "Approved", null);
        f.line("WP-910007", "E1099", "2026-11-18", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-17", "Welding", 8, "Draft", null);
        f.line("WP-910007", "E1099", "2026-11-19", "Welding", 8, "TK", null);
        f.line("WP-910007", "E1099", "2026-11-14", "Welding", 8, "Returned", null);
        f.line("WP-910007", "E1099", "2026-11-15", "Welding", 8, "Rejected", null);
        f.line("WP-910008", "E1201", "2026-11-20", "Cutting", 8, "Approved", null); // the day after the end date
        f.line("WP-910008", "E1201", "2026-11-12", "Cutting", 8, "Approved", null); // the day before the start date
        f.line("WP-910022", "E1205", "2026-11-16", "Cutting", 8, "Approved", null); // PRJ-140
    }

    private void onlyPrj139(String persona) {
        jdbc.update("DELETE FROM bpa.user_project WHERE username = ? AND project_ref = 'PRJ-140'", persona);
    }

    private JsonNode ok(String persona, String path) {
        HttpResponse<String> response = flow.loggedInAs(persona).get(path);
        assertThat(response.statusCode()).as(persona + " " + path + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    private int status(String persona, String path) {
        return flow.loggedInAs(persona).get(path).statusCode();
    }

    private static JsonNode column(JsonNode work, String status) {
        for (JsonNode c : work.path("statuses")) {
            if (status.equals(c.path("status").asText())) {
                return c;
            }
        }
        throw new AssertionError("no status column " + status + " in " + work);
    }

    private static JsonNode card(JsonNode work, String status, String task) {
        for (JsonNode r : column(work, status).path("roles")) {
            if (task.equals(r.path("task").asText())) {
                return r;
            }
        }
        return null;
    }

    private static JsonNode row(JsonNode wph, String number) {
        for (JsonNode r : wph.path("rows")) {
            if (number.equals(r.path("workpackNumber").asText())) {
                return r;
            }
        }
        return null;
    }

    // --- the six scenarios of BPA-140 --------------------------------------------------------------------------------------------

    @Test
    void BPA140_workPackCountsFollowTheData() {
        workPacks();
        onlyPrj139("production-planner");

        JsonNode work = ok("production-planner", WORK + "?" + RANGE);

        assertThat(work.path("statuses")).extracting(c -> c.path("status").asText()).containsExactly("Draft", "Released", "In Progress");
        assertThat(column(work, "Draft").path("count").asInt()).isEqualTo(3);
        assertThat(column(work, "Released").path("count").asInt()).isEqualTo(2);
        assertThat(column(work, "In Progress").path("count").asInt()).as("Completed and PRJ-140 are not counted").isEqualTo(5);
    }

    @Test
    void BPA140_actualManHoursAreTheApprovedLines() {
        workPacks();
        hours();
        onlyPrj139("production-planner");

        JsonNode man = ok("production-planner", MAN + "?" + RANGE);
        JsonNode wph = ok("production-planner", WPH + "?" + RANGE);

        assertThat(man.path("actualHours").asDouble()).as("Draft, Submitted, Returned and Rejected lines are not approved hours").isEqualTo(40.0);
        assertThat(row(wph, "WP-910006").path("actualHours").asDouble()).isEqualTo(24.0);
        assertThat(row(wph, "WP-910007").path("actualHours").asDouble()).isEqualTo(16.0);
    }

    @Test
    void BPA140_hoursOutsideTheDatesAreNotCounted() {
        workPacks();
        hours();
        onlyPrj139("production-planner");

        JsonNode man = ok("production-planner", MAN + "?" + RANGE);
        JsonNode wph = ok("production-planner", WPH + "?" + RANGE);

        assertThat(man.path("actualHours").asDouble()).as("the 8 h of 20 Nov and the 8 h of 12 Nov are outside").isEqualTo(40.0);
        assertThat(row(wph, "WP-910008").path("actualHours").asDouble()).isZero();
        assertThat(ok("production-planner", MAN + "?from=2026-11-12&to=2026-11-20").path("actualHours").asDouble()).as("a wider range takes them").isEqualTo(56.0);
    }

    @Test
    void BPA140_datesTheWrongWayRoundAreRefused() {
        workPacks();
        for (String path : List.of(WORK, MAN, WPH)) {
            assertThat(status("production-planner", path + "?from=2026-11-19&to=2026-11-13")).as(path + " from after to").isEqualTo(400);
            assertThat(status("production-planner", path + "?from=2026-11-13")).as(path + " one date alone").isEqualTo(400);
            assertThat(status("production-planner", path + "?to=2026-11-19")).as(path + " one date alone").isEqualTo(400);
            assertThat(status("production-planner", path + "?from=2026-13-45&to=2026-11-19")).as(path + " not a date").isEqualTo(400);
        }
    }

    @Test
    void BPA140_onlyMyProjects() {
        workPacks();
        hours();
        onlyPrj139("production-planner");

        HttpResponse<String> refused = flow.loggedInAs("production-planner").get(MAN + "?" + RANGE + "&project=PRJ-140");
        assertThat(refused.statusCode()).as(refused.body()).isEqualTo(403);
        assertThat(json(refused.body()).path("detail").asText()).isEqualTo("Project PRJ-140 is not assigned to you");
        assertThat(status("production-planner", WORK + "?" + RANGE + "&project=PRJ-140")).isEqualTo(403);
        assertThat(status("production-planner", WPH + "?" + RANGE + "&project=PRJ-139&project=PRJ-140")).isEqualTo(403);
        assertThat(ok("production-planner", MAN + "?" + RANGE).path("actualHours").asDouble()).as("with no project parameter the figures exclude PRJ-140").isEqualTo(40.0);
        assertThat(ok("production-planner", MAN + "?" + RANGE + "&project=PRJ-139").path("workpacks").asInt()).as("PRJ-139 only: 2 Released, 5 In Progress, 1 Completed").isEqualTo(8);
    }

    @Test
    void BPA140_anotherGroupIsRefused() {
        workPacks();
        for (String group : List.of("project-engineer", "production-team")) { // BPA-118: leadership left this list, it reads these two now
            assertThat(status(group, MAN + "?" + RANGE)).as(group + " on man-hours").isEqualTo(403);
            assertThat(status(group, WPH + "?" + RANGE)).as(group + " on work-pack-hours").isEqualTo(403);
        }
        assertThat(status("project-engineer", WORK + "?" + RANGE)).as("every persona reads the work figures").isEqualTo(200);
        for (String group : MAN_GROUPS) {
            assertThat(status(group, MAN + "?" + RANGE)).as(group).isEqualTo(200);
        }
    }

    // --- extras ------------------------------------------------------------------------------------------------------------------

    @Test
    void BPA140_estimatedIsTheSumOfThePhasesAndPhasesCarryNoEarnedHours() {
        workPacks();
        hours();
        onlyPrj139("production-planner");

        JsonNode man = ok("production-planner", MAN + "?" + RANGE);

        assertThat(man.path("workpacks").asInt()).as("Released, In Progress and Completed Work Packs with phases, in scope").isEqualTo(8);
        assertThat(man.path("estimatedHours").asDouble()).isEqualTo(5 * 160.0 + 50.0);
        JsonNode cutting = null;
        for (JsonNode p : man.path("phases")) {
            if ("Cutting".equals(p.path("phase").asText())) {
                cutting = p;
            }
        }
        assertThat(cutting).isNotNull();
        assertThat(cutting.path("estimatedHours").asDouble()).isEqualTo(5 * 100.0 + 50.0);
        assertThat(cutting.path("actualHours").asDouble()).isEqualTo(24.0);
        assertThat(cutting.has("earnedHours")).as("no earned per phase: no source, no invented split").isFalse();
    }

    @Test
    void BPA140_earnedIsTheStoredValueOfTheLastLockedWeekAndIsNotRecomputed() {
        workPacks();
        onlyPrj139("production-planner");
        f.period("2026-11-05", "Locked");
        f.period("2026-11-12", "Locked");
        f.period("2026-11-19", "CutOff");
        f.activityProgress("A-2201", "2026-11-05", 20, 100.0);
        f.activityProgress("A-2201", "2026-11-12", 30, 120.5);
        f.activityProgress("A-2202", "2026-11-12", 10, 30.0);
        f.activityProgress("A-2201", "2026-11-19", 90, 999.0); // the open week is not Locked
        f.workpack("WP-910030", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910030", "Cutting", 10);
        f.progress("WP-910030", "2026-11-12", 77.0, 0);

        JsonNode man = ok("production-planner", MAN + "?" + RANGE);

        assertThat(man.path("earnedHours").asDouble()).as("the last Locked week on or before the end date: A-2201 120.5 + A-2202 30").isEqualTo(150.5);
        assertThat(ok("production-planner", MAN + "?from=2026-10-30&to=2026-11-05").path("earnedHours").asDouble()).as("an earlier range reads the earlier Locked week").isEqualTo(100.0);
        assertThat(man.path("earnedHours").asDouble()).as("the stored value, not a recomputation from the Work Packs' percentages").isNotEqualTo(77.0 * 10 / 100);
    }

    @Test
    void BPA140_planHoursAreSummedUpToTheEndOfTheRange() {
        workPacks();
        onlyPrj139("production-planner");
        f.planWeek("A-2201", "2026-11-12", 50);
        f.planWeek("A-2201", "2026-11-19", 40);
        f.planWeek("A-2201", "2026-11-26", 30);
        f.planWeek("A-2202", "2026-11-19", 10);
        f.planWeek("A-2206", "2026-11-19", 500); // PRJ-140

        assertThat(ok("production-planner", MAN + "?" + RANGE).path("planHours").asDouble()).isEqualTo(100.0);
        assertThat(ok("production-planner", MAN + "?from=2026-11-06&to=2026-11-12").path("planHours").asDouble()).isEqualTo(50.0);
        f.planWeek("A-2201", "2026-11-05", 5);
        reset139Plan();
        assertThat(ok("production-planner", MAN + "?" + RANGE).has("planHours")).as("no plan rows, no planHours").isFalse();
    }

    private void reset139Plan() {
        jdbc.update("DELETE FROM bpa.activity_plan_week");
    }

    @Test
    void BPA140_earnedPerWorkPackIsTheApprovedPercentOfTheEstimate() {
        workPacks();
        onlyPrj139("production-planner");
        f.period("2026-11-12", "Locked");
        f.progress("WP-910006", "2026-11-12", 50.0, 30);

        JsonNode wph = ok("production-planner", WPH + "?" + RANGE);

        assertThat(row(wph, "WP-910006").path("estimatedHours").asDouble()).isEqualTo(160.0);
        assertThat(row(wph, "WP-910006").path("earnedHours").asDouble()).as("50 % of 160 h (ASSUMPTION, shown to Faraz)").isEqualTo(80.0);
        assertThat(row(wph, "WP-910007").path("earnedHours").asDouble()).as("no progress, no earned hours").isZero();
        assertThat(row(wph, "WP-910006").path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(row(wph, "WP-910006").path("phases")).extracting(JsonNode::asText).containsExactly("Cutting", "Welding");
        assertThat(row(wph, "WP-910001")).as("a Draft Work Pack has no hours row").isNull();
        assertThat(row(wph, "WP-910022")).as("PRJ-140 is not the user's").isNull();
    }

    @Test
    void BPA148_aWorkPackKeepsItsLastApprovedPercentInLaterLockedWeeksThatHaveNoRowForIt() {
        workPacks();
        onlyPrj139("production-planner");
        f.period("2026-11-05", "Locked");
        f.period("2026-11-12", "Locked");
        f.progress("WP-910006", "2026-11-05", 50.0, 30); // a Completed Work Pack has no row in the weeks after it reached its percentage
        f.progress("WP-910007", "2026-11-05", 20.0, 0);
        f.progress("WP-910007", "2026-11-12", 40.0, 20);

        JsonNode wph = ok("production-planner", WPH + "?" + RANGE);

        assertThat(row(wph, "WP-910006").path("earnedHours").asDouble()).as("50 % of 160 h, carried to the last Locked week").isEqualTo(80.0);
        assertThat(row(wph, "WP-910007").path("earnedHours").asDouble()).as("its own row of the last Locked week wins: 40 % of 160 h").isEqualTo(64.0);
    }

    @Test
    void BPA140_aUserWithNoProjectGetsZeroFiguresNotAnError() {
        workPacks();
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'production-planner'");

        JsonNode work = ok("production-planner", WORK + "?" + RANGE);
        JsonNode man = ok("production-planner", MAN + "?" + RANGE);

        assertThat(column(work, "Draft").path("count").asInt()).isZero();
        assertThat(man.path("workpacks").asInt()).isZero();
        assertThat(man.path("estimatedHours").asDouble()).isZero();
        assertThat(ok("production-planner", WPH + "?" + RANGE).path("rows")).isEmpty();
    }

    @Test
    void BPA140_unauthenticatedIs401() {
        TestBrowser nobody = new TestBrowser(port);
        for (String path : List.of(WORK, MAN, WPH)) {
            assertThat(nobody.get(path + "?" + RANGE).statusCode()).as(path).isEqualTo(401);
        }
    }

    @Test
    void BPA140_timeSheetCardsCountTimeSheetsInTheDatesAndShowTheOldestWait() {
        workPacks();
        onlyPrj139("timekeeper");
        // at the Timekeeper: one time sheet dated in the range (submitted 16 Nov 06:00, 72 h ago) and one dated 10 Nov (outside it)
        f.line("WP-910009", "E1202", "2026-11-16", "Cutting", 8, "TK", Instant.parse("2026-11-16T06:00:00Z"));
        f.line("WP-910010", "E1203", "2026-11-10", "Cutting", 8, "TK", Instant.parse("2026-11-10T06:00:00Z"));
        // at the Production Supervisor since the Timekeeper's decision (48 h ago); at PPC since the Production Supervisor's (12 h ago)
        f.line("WP-910009", "E1204", "2026-11-16", "Welding", 8, "PS", Instant.parse("2026-11-16T07:00:00Z"));
        f.decision("WP-910009", "PS", "Timekeeper", "Validated", Instant.parse("2026-11-17T06:00:00Z"));
        f.line("WP-910009", "E1205", "2026-11-17", "Cutting", 8, "Ppc", Instant.parse("2026-11-16T08:00:00Z"));
        f.decision("WP-910009", "Ppc", "ProductionSupervisor", "Approved", Instant.parse("2026-11-18T18:00:00Z"));

        JsonNode inRange = ok("timekeeper", WORK + "?" + RANGE);
        JsonNode validate = card(inRange, "In Progress", "Validate hours");
        JsonNode approve = card(inRange, "In Progress", "Approve hours");
        JsonNode finalApproval = card(inRange, "In Progress", "Final approval of hours");

        assertThat(validate.path("count").asInt()).as("only the time sheet dated in the range").isEqualTo(1);
        assertThat(validate.path("group").asText()).isEqualTo("timekeeper");
        assertThat(validate.path("unit").asText()).isEqualTo("Time sheets");
        assertThat(validate.path("oldestWaitHours").asDouble()).isEqualTo(72.0);
        assertThat(approve.path("group").asText()).isEqualTo("production-supervisor");
        assertThat(approve.path("count").asInt()).isEqualTo(1);
        assertThat(approve.path("oldestWaitHours").asDouble()).isEqualTo(48.0);
        assertThat(finalApproval.path("group").asText()).isEqualTo("ppc-team");
        assertThat(finalApproval.path("oldestWaitHours").asDouble()).isEqualTo(12.0);

        JsonNode earlier = ok("timekeeper", WORK + "?from=2026-11-06&to=2026-11-12");
        assertThat(card(earlier, "In Progress", "Validate hours").path("count").asInt()).as("the date filter moves the time sheet cards").isEqualTo(1);
        assertThat(card(earlier, "In Progress", "Validate hours").path("oldestWaitHours").asDouble()).isEqualTo(9 * 24.0);
        assertThat(card(earlier, "In Progress", "Approve hours")).as("nothing waits there in that range").isNull();
    }

    @Test
    void BPA140_cardsFromTheOtherTables() {
        f.workpack("WP-910004", "A-2201", "Released", "AwaitingFile");
        f.signOff("WP-910004", Instant.parse("2026-11-17T06:00:00Z"));
        f.setUpdatedAt("WP-910004", Instant.parse("2026-11-18T06:00:00Z"));
        f.workpack("WP-910005", "A-2201", "Released", "Assigned");
        f.schedule("WP-910005");
        f.period("2026-11-12", "Locked");
        f.period("2026-11-19", "CutOff");

        JsonNode work = ok("ppc-team", WORK + "?" + RANGE);

        assertThat(card(work, "Released", "Submit Worker assignment").path("count").asInt()).isEqualTo(1);
        assertThat(card(work, "Released", "Submit Worker assignment").path("group").asText()).isEqualTo("production-team");
        assertThat(card(work, "Released", "Submit Worker assignment").path("oldestWaitHours").asDouble()).isEqualTo(24.0);
        assertThat(card(work, "Released", "Schedule Work Pack").path("count").asInt()).as("Released with no schedule").isEqualTo(1);
        assertThat(card(work, "Released", "Schedule Work Pack").path("group").asText()).isEqualTo("production-planner");
        assertThat(card(work, "Released", "Schedule Work Pack").path("oldestWaitHours").asDouble()).isEqualTo(48.0);
        JsonNode week = card(work, "In Progress", "Approve the week's progress");
        assertThat(week.path("unit").asText()).isEqualTo("Weeks");
        assertThat(week.path("count").asInt()).as("the open week only, not the Locked one").isEqualTo(1);
        assertThat(week.path("group").asText()).isEqualTo("project-manager");
        assertThat(week.path("oldestWaitHours").asDouble()).as("the cut-off is after now: clamped at 0").isZero();
    }

    @Test
    void BPA140_aCardWithNothingWaitingIsAbsent() {
        workPacks();

        JsonNode work = ok("ppc-team", WORK + "?" + RANGE);

        assertThat(column(work, "In Progress").path("roles")).as("no submission, no open week").isEmpty();
        assertThat(card(work, "Released", "Submit Worker assignment").path("count").asInt()).isEqualTo(1);
    }

    @Test
    void BPA140_progressGainedLastWeekEarnedAndEstimated() {
        workPacks();
        onlyPrj139("ppc-team");
        f.period("2026-11-12", "Locked");
        f.progress("WP-910006", "2026-11-12", 50.0, 30);
        f.progress("WP-910007", "2026-11-12", 40.0, 30);
        f.activityProgress("A-2201", "2026-11-12", 30, 120.5);
        f.activityProgress("A-2202", "2026-11-12", 10, 30.0);

        JsonNode progress = ok("ppc-team", WORK + "?" + RANGE).path("progress");

        assertThat(progress.path("gainedLastWeekPoints").asDouble()).as("average of (approved - previous) of the In Progress Work Packs that have a Locked row: (20 + 10) / 2").isEqualTo(15.0);
        assertThat(progress.path("lastWeekEnding").asText()).isEqualTo("2026-11-12");
        assertThat(progress.path("earnedHours").asDouble()).isEqualTo(150.5);
        assertThat(progress.path("estimatedHours").asDouble()).isEqualTo(5 * 160.0 + 50.0);
    }

    @Test
    void BPA140_tasksPendingRowsOfTheDepartment() {
        workPacks();
        onlyPrj139("ppc-team");
        onlyPrj139("supervisor");
        f.line("WP-910009", "E1202", "2026-11-16", "Cutting", 8, "TK", Instant.parse("2026-11-16T06:00:00Z"));

        JsonNode ppc = ok("ppc-team", WORK + "?" + RANGE).path("tasksPending");
        JsonNode production = ok("supervisor", WORK + "?" + RANGE).path("tasksPending");

        assertThat(ppc).extracting(r -> r.path("type").asText()).contains("Draft Work Packs", "Released, not scheduled", "Hours with PPC Team").doesNotContain("FMS rows not read (Week 46)");
        assertThat(valueOf(ppc, "Draft Work Packs")).isEqualTo(3.0);
        assertThat(production).extracting(r -> r.path("type").asText()).contains("Work Packs in progress", "Waiting for Workers", "Hours with Timekeeper", "Hours with Production Supervisor");
        assertThat(valueOf(production, "Work Packs in progress")).isEqualTo(5.0);
        assertThat(valueOf(production, "Waiting for Workers")).isEqualTo(1.0);
        assertThat(valueOf(production, "Hours with Timekeeper")).isEqualTo(1.0);
        assertThat(production.get(0).path("unit").asText()).isEqualTo("count");
    }

    @Test
    void BPA140_theStartAndEndDatesThemselvesCount() {
        workPacks();
        onlyPrj139("production-planner");
        f.line("WP-910006", "E1021", "2026-11-13", "Cutting", 3, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-19", "Cutting", 5, "Approved", null);

        assertThat(ok("production-planner", MAN + "?" + RANGE).path("actualHours").asDouble()).as("both ends are inclusive").isEqualTo(8.0);
    }

    @Test
    void BPA140_aUserWithNoProjectSeesNoWeeksWaiting() {
        workPacks();
        f.period("2026-11-19", "CutOff");
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'project-manager'");

        JsonNode work = ok("project-manager", WORK + "?" + RANGE);

        assertThat(column(work, "In Progress").path("roles")).isEmpty();
        assertThat(valueOf(work.path("tasksPending"), "Weeks waiting for approval")).isZero();
    }

    private static double valueOf(JsonNode rows, String type) {
        for (JsonNode r : rows) {
            if (type.equals(r.path("type").asText())) {
                return r.path("value").asDouble();
            }
        }
        throw new AssertionError("no tasksPending row " + type + " in " + rows);
    }
}
