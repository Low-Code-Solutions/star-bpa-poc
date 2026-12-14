package com.lcs.star.bpa;

import static com.lcs.star.bpa.CamundaSteps.json;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import java.net.http.HttpResponse;
import java.time.Instant;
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
 * BPA-118 checkpoint 4 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-118.md, section 12; decision of the Build Lead, 7 Dec 2026, without the Product Owner's approval): the additive,
 * optional fields the leadership widgets need, on reads that already exist. No new table. Today is 2026-11-19 06:00 UTC (a Thursday); the business zone is Asia/Riyadh. Facts only: every threshold is the portal's.
 * PRJ-139 holds the figures; PRJ-142 (not the user's) holds rows that must never show. Rows are written by {@link DashboardFixture}.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class LeadershipAdditiveReadsApiTest {

    static final Instant TODAY = Instant.parse("2026-11-19T06:00:00Z");
    static final String BASE = "/api/v1/me/dashboard/";
    static final String RANGE = "?from=2026-11-01&to=2026-11-19";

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
        f.resetWorkers();
        f.resetYards();
        jdbc.update("TRUNCATE bpa.worker_assignment, bpa.assignment_file CASCADE");
        new RevisionFlow(port, jdbc).seedAppUsers();
        AssignmentFlow.assignPersonasTheSeededProjects(jdbc);
        flow = new AssignmentFlow(port, jdbc);
        jdbc.update("DELETE FROM bpa.project_info");
        jdbc.update("INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by) VALUES ('PRJ-139', 'Synthetic Module Package A', 'In Progress', 'On track', 'test', 'test')");
        jdbc.update("INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by) VALUES ('PRJ-140', 'Synthetic Module Package B', 'Planned', 'Not started', 'test', 'test')");
    }

    private JsonNode ok(String path) {
        HttpResponse<String> response = flow.loggedInAs("leadership").get(path);
        assertThat(response.statusCode()).as(path + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    private void assign(String number, String worker) {
        jdbc.update("INSERT INTO bpa.assignment_file (file_name, sha256, uploaded_by, received_at, created_by, updated_by) SELECT 'synthetic.xlsx', 'x', 'production-team', now(), 'test', 'test' "
                + "WHERE NOT EXISTS (SELECT 1 FROM bpa.assignment_file)");
        jdbc.update("INSERT INTO bpa.worker_assignment (workpack_id, worker_id, estimated_hours, assignment_file_id, created_by, updated_by) "
                + "SELECT w.id, k.id, 40, (SELECT id FROM bpa.assignment_file LIMIT 1), 'test', 'test' FROM bpa.workpack w, bpa.worker k WHERE w.workpack_number = ? AND k.employee_ref = ?", number, worker);
    }

    /** PRJ-142 and its activity A-2401 (the demo seed is not loaded in tests): a project that is not the user's. */
    private void otherProject() {
        jdbc.update("INSERT INTO bpa.project_job_code (project_ref, job_code_ref, created_by, updated_by) VALUES ('PRJ-142', 'JC-142', 'test', 'test') ON CONFLICT (project_ref) DO NOTHING");
        jdbc.update("INSERT INTO bpa.wbs (wbs_ref, project_ref, created_by, updated_by) VALUES ('15001', 'PRJ-142', 'test', 'test') ON CONFLICT (wbs_ref) DO NOTHING");
        jdbc.update("INSERT INTO bpa.activity (activity_ref, activity_name, wbs_ref, fac_crpo, fac_type, fac_name, discipline, baseline_start, baseline_end, budgeted_units, created_by, updated_by) "
                + "VALUES ('A-2401', 'Synthetic piping skid K-01', '15001', '142', 'Skid', 'K-01', 'Piping', DATE '2027-02-01', DATE '2027-03-15', 600, 'test', 'test') ON CONFLICT (activity_ref) DO NOTHING");
    }

    private String roleOf(String worker) {
        return jdbc.queryForObject("SELECT role FROM bpa.worker WHERE employee_ref = ?", String.class, worker);
    }

    private static JsonNode byKey(JsonNode array, String key, String value) {
        for (JsonNode n : array) {
            if (value.equals(n.path(key).asText())) {
                return n;
            }
        }
        return null;
    }

    @Test
    void BPA118_workPackHoursCarryTheStatusAndThePlannedDates() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.schedule("WP-910006"); // 10 Nov to 30 Nov
        f.workpack("WP-910007", "A-2202", "Released", "AwaitingFile");
        f.phase("WP-910007", "Welding", 50);

        JsonNode rows = ok(BASE + "work-pack-hours" + RANGE).path("rows");

        JsonNode scheduled = byKey(rows, "workpackNumber", "WP-910006");
        assertThat(scheduled.path("status").asText()).isEqualTo("In Progress");
        assertThat(scheduled.path("plannedStart").asText()).isEqualTo("2026-11-10");
        assertThat(scheduled.path("plannedEnd").asText()).isEqualTo("2026-11-30");
        JsonNode unscheduled = byKey(rows, "workpackNumber", "WP-910007");
        assertThat(unscheduled.path("status").asText()).isEqualTo("Released");
        assertThat(unscheduled.has("plannedStart")).as("no schedule, no dates").isFalse();
        assertThat(unscheduled.has("plannedEnd")).isFalse();
    }

    @Test
    void BPA118_nextWeekCountsTheCrewByPositionAndWhoIsOnLeave() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.workpack("WP-910008", "A-2201", "Draft", null); // a Draft has no crew that counts
        assign("WP-910006", "E1021");
        assign("WP-910006", "E1099");
        assign("WP-910006", "E1201");
        assign("WP-910008", "E1202");
        f.leave("E1021", "2026-11-22", "2026-11-23"); // inside next week, 20 to 26 Nov: on leave
        f.leave("E1099", "2026-11-10", "2026-11-19"); // ends the day before next week: not on leave

        JsonNode next = ok(BASE + "manpower" + RANGE).path("nextWeek");

        assertThat(next.path("from").asText()).isEqualTo("2026-11-20");
        assertThat(next.path("to").asText()).isEqualTo("2026-11-26");
        int crew = 0;
        int onLeave = 0;
        for (JsonNode p : next.path("positions")) {
            crew += p.path("available").asInt() + p.path("onLeave").asInt();
            onLeave += p.path("onLeave").asInt();
        }
        assertThat(crew).as("E1021, E1099, E1201; the Draft's E1202 is no crew").isEqualTo(3);
        assertThat(onLeave).isEqualTo(1);
        JsonNode position = byKey(next.path("positions"), "position", roleOf("E1021"));
        assertThat(position.path("onLeave").asInt()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void BPA148_crewsByYardSupervisorCountTheCrewTheTypesTheHoursAndTheLeaveOfNextWeek() {
        jdbc.update("INSERT INTO bpa.yard (work_location, supervisor_employee_ref, supervisor_name, created_by, updated_by) VALUES ('Yard A', 'E8001', 'Yard Supervisor 001', 'test', 'test') "
                + "ON CONFLICT (work_location) DO UPDATE SET supervisor_name = 'Yard Supervisor 001'");
        jdbc.update("UPDATE bpa.worker SET work_location = 'Yard A' WHERE employee_ref = 'E2001'"); // the agency Worker joins the yard
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        assign("WP-910006", "E1021");
        assign("WP-910006", "E1099");
        assign("WP-910006", "E2001");
        f.line("WP-910006", "E1021", "2026-11-16", "Cutting", 8, "Approved", null);
        f.line("WP-910006", "E1099", "2026-11-16", "Cutting", 4, "Draft", null);
        f.leave("E1021", "2026-11-22", "2026-11-23"); // inside next week, 20 to 26 Nov

        JsonNode crew = byKey(ok(BASE + "manpower" + RANGE).path("crews"), "yardSupervisor", "Yard Supervisor 001");

        assertThat(crew).isNotNull();
        assertThat(crew.path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(crew.path("crew").asInt()).as("E1021, E1099 and E2001 are assigned").isEqualTo(3);
        assertThat(crew.path("directHire").asInt()).isEqualTo(2);
        assertThat(crew.path("rental").asInt()).isEqualTo(1);
        assertThat(crew.path("withHours").asInt()).as("E1021 and E1099 booked hours in the range").isEqualTo(2);
        assertThat(crew.path("approvedHours").asDouble()).isEqualTo(8.0);
        assertThat(crew.path("onLeaveNextWeek").asInt()).isEqualTo(1);
    }

    @Test
    void BPA148_aWorkerRowNamesItsProjectAndTheWorkPackAndPhaseWithTheMostHours() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.line("WP-910006", "E1021", "2026-11-16", "Cutting", 3, "Approved", null);
        f.line("WP-910006", "E1021", "2026-11-17", "Welding", 5, "Approved", null);

        JsonNode w = byKey(ok(BASE + "workers" + RANGE).path("rows"), "badgeNo", "E1021");

        assertThat(w.path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(w.path("workpackPhase").asText()).isEqualTo("WP-910006 · Welding");
    }

    @Test
    void BPA148_manHoursCarryTheWeeklySeriesAndTheEarnedPlanAndWorkPacksOfEachPhase() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.workpack("WP-910007", "A-2202", "Completed", "Assigned");
        f.phase("WP-910007", "Welding", 50);
        f.workpack("WP-910008", "A-2201", "Draft", null);
        f.phase("WP-910008", "Cutting", 999);
        f.period("2026-11-05", "Locked");
        f.period("2026-11-12", "Locked");
        f.period("2026-11-19", "CutOff");
        f.activityProgress("A-2201", "2026-11-05", 30, 30.0);
        f.activityProgress("A-2201", "2026-11-12", 60, 60.0);
        f.activityProgress("A-2202", "2026-11-12", 10, 15.0);
        f.progress("WP-910006", "2026-11-12", 30.0, 10);
        f.progress("WP-910007", "2026-11-12", 10.0, 0);
        f.planWeek("A-2201", "2026-11-05", 40);
        f.planWeek("A-2201", "2026-11-12", 30);
        f.line("WP-910006", "E1021", "2026-11-10", "Cutting", 8, "Approved", null); // week ending 12 Nov
        f.line("WP-910006", "E1021", "2026-11-14", "Cutting", 6, "Approved", null); // week ending 19 Nov, not locked

        JsonNode m = ok(BASE + "man-hours" + RANGE);

        JsonNode weekly = m.path("weekly");
        assertThat(weekly.size()).as("the nine weeks ending with the week of the range end").isEqualTo(9);
        assertThat(weekly.get(8).path("weekEnding").asText()).isEqualTo("2026-11-19");
        JsonNode locked = byKey(weekly, "weekEnding", "2026-11-12");
        assertThat(locked.path("locked").asBoolean()).isTrue();
        assertThat(locked.path("earnedHours").asDouble()).as("75 h cumulative at 12 Nov minus 30 h at 5 Nov").isEqualTo(45.0);
        assertThat(locked.path("actualHours").asDouble()).isEqualTo(8.0);
        JsonNode open = byKey(weekly, "weekEnding", "2026-11-19");
        assertThat(open.path("locked").asBoolean()).isFalse();
        assertThat(open.has("earnedHours")).as("an open week has no earned hours yet").isFalse();
        assertThat(open.path("actualHours").asDouble()).isEqualTo(6.0);

        JsonNode cutting = byKey(m.path("phases"), "phase", "Cutting");
        assertThat(cutting.path("earnedHours").asDouble()).as("30% of 100 h at the last Locked week").isEqualTo(30.0);
        assertThat(cutting.path("planHours").asDouble()).as("the plan of 70 h shared by the phases' estimates (100 of 150)").isEqualTo(46.7);
        assertThat(cutting.path("workpacks").path("draft").asInt()).isEqualTo(1);
        assertThat(cutting.path("items").size()).as("the Work Packs of the phase, a Draft too").isEqualTo(2);
        assertThat(cutting.path("items").get(0).path("workpackNumber").asText()).isEqualTo("WP-910006");
        assertThat(cutting.path("items").get(0).path("estimatedHours").asDouble()).isEqualTo(100.0);
        assertThat(cutting.path("items").get(1).path("status").asText()).isEqualTo("Draft");
        assertThat(cutting.path("workpacks").path("inProgress").asInt()).isEqualTo(1);
        JsonNode welding = byKey(m.path("phases"), "phase", "Welding");
        assertThat(welding.path("earnedHours").asDouble()).isEqualTo(5.0);
        assertThat(welding.path("planHours").asDouble()).isEqualTo(23.3);
        assertThat(welding.path("workpacks").path("completed").asInt()).isEqualTo(1);
    }

    @Test
    void BPA118_readinessGroupsAddUpToTheDraftWorkPacks() {
        String unreserved = jdbc.queryForObject("SELECT material_ref FROM bpa.material WHERE material_ref NOT IN (SELECT material_ref FROM bpa.material_reservation WHERE drawing_ref = 'DWG-118') "
                + "ORDER BY material_ref LIMIT 1", String.class);
        // DWG-118 is approved, DWG-140 is at IFR: the latest non-Superseded revision decides (the release check's own rule)
        jdbc.update("INSERT INTO bpa.drawing_revision (drawing_ref, revision, status, registered_at, created_by, updated_by) VALUES ('DWG-118', 'Z9', 'IFC', now() + interval '1 day', 'test', 'test')");
        jdbc.update("INSERT INTO bpa.drawing_revision (drawing_ref, revision, status, registered_at, created_by, updated_by) VALUES ('DWG-140', 'Z9', 'IFR', now() + interval '1 day', 'test', 'test')");
        f.workpack("WP-910008", "A-2201", "Draft", null); // DWG-118, no material lines, approved: ready
        f.workpack("WP-910009", "A-2201", "Draft", null); // DWG-118, one unreserved material: waiting for materials
        jdbc.update("INSERT INTO bpa.workpack_phase (workpack_id, phase, manhours, created_by, updated_by) SELECT id, 'Cutting', 10, 'test', 'test' FROM bpa.workpack WHERE workpack_number = 'WP-910009'");
        jdbc.update("INSERT INTO bpa.workpack_material (workpack_id, material_ref, phase, created_by, updated_by) SELECT id, ?, 'Cutting', 'test', 'test' FROM bpa.workpack WHERE workpack_number = 'WP-910009'",
                unreserved);
        f.workpack("WP-910021", "A-2206", "Draft", null); // DWG-140 at IFR: waiting for the drawing
        f.workpack("WP-910022", "A-2201", "In Progress", "Assigned"); // not a Draft: not counted

        JsonNode work = ok(BASE + "work" + RANGE);
        JsonNode r = work.path("readiness");
        // BPA-148: Drafts with no open Camunda task are shown at the role that would hold them: ready at the Project Engineer, waiting for materials or the drawing at the Time & Method Analyst
        JsonNode draftRoles = work.path("statuses").get(0).path("roles");
        assertThat(byKey(draftRoles, "group", "project-engineer").path("count").asInt()).isEqualTo(1);
        assertThat(byKey(draftRoles, "group", "time-method-analyst").path("count").asInt()).isEqualTo(2);

        assertThat(r.path("drafts").asInt()).isEqualTo(3);
        assertThat(r.path("ready").asInt()).isEqualTo(1);
        assertThat(r.path("waitingMaterials").asInt()).isEqualTo(1);
        assertThat(r.path("waitingDrawing").asInt()).isEqualTo(1);
        assertThat(r.path("waitingRevision").asInt()).as("no source for an open revision notice (Q4)").isZero();
        // BPA-148: the estimated hours the Drafts of each group hold (sum of their phase man-hours)
        JsonNode held = r.path("hoursHeld");
        assertThat(held.path("waitingMaterials").asDouble()).isEqualTo(10.0);
        assertThat(held.path("ready").asDouble()).isZero();
        assertThat(held.path("waitingDrawing").asDouble()).isZero();
        assertThat(held.path("waitingRevision").asDouble()).isZero();
    }

    @Test
    void BPA118_statusShareCountsTheWorkPacksOfEachProjectByStatus() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.workpack("WP-910007", "A-2202", "In Progress", "Assigned");
        f.workpack("WP-910008", "A-2201", "Draft", null);
        f.workpack("WP-910009", "A-2201", "Released", "AwaitingFile");
        f.workpack("WP-910010", "A-2202", "Completed", "Assigned");
        f.workpack("WP-910021", "A-2206", "Draft", null);

        JsonNode rows = ok(BASE + "projects").path("rows");

        JsonNode a = byKey(rows, "projectRef", "PRJ-139").path("workpackStatus");
        assertThat(a.path("draft").asInt()).isEqualTo(1);
        assertThat(a.path("released").asInt()).isEqualTo(1);
        assertThat(a.path("inProgress").asInt()).isEqualTo(2);
        assertThat(a.path("completed").asInt()).isEqualTo(1);
        JsonNode b = byKey(rows, "projectRef", "PRJ-140").path("workpackStatus");
        assertThat(b.path("draft").asInt()).as("a project that is not live is still counted").isEqualTo(1);
        assertThat(b.path("inProgress").asInt()).isZero();
    }

    @Test
    void BPA118_timeSheetRowsCarryHowLongTheyWaitAndHowOftenTheyWereReturned() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.line("WP-910006", "E1021", "2026-11-10", "Cutting", 8, "TK", Instant.parse("2026-11-17T06:00:00Z")); // 48 h before now: waits exactly 48 h
        f.line("WP-910006", "E1099", "2026-11-11", "Cutting", 8, "PS", Instant.parse("2026-11-16T06:00:00Z"));
        f.decision("WP-910006", "PS", "Timekeeper", "Validated", Instant.parse("2026-11-18T05:00:00Z")); // entered the stage 25 h ago
        f.line("WP-910006", "E1201", "2026-11-12", "Cutting", 8, "Returned", null);
        f.line("WP-910006", "E1202", "2026-11-13", "Cutting", 8, "Approved", null);
        f.returnedAgain("WP-910006"); // a second Returned submission of the same Work Pack

        JsonNode rows = ok(BASE + "time-sheets" + RANGE).path("rows");

        assertThat(byKey(rows, "workDate", "2026-11-10").path("waitingHours").decimalValue()).isEqualByComparingTo("48");
        assertThat(byKey(rows, "workDate", "2026-11-11").path("waitingHours").decimalValue()).isEqualByComparingTo("25");
        JsonNode returned = byKey(rows, "workDate", "2026-11-12");
        assertThat(returned.path("returnedTimes").asInt()).isEqualTo(2);
        assertThat(returned.has("waitingHours")).as("a Returned line waits for nobody").isFalse();
        JsonNode approved = byKey(rows, "workDate", "2026-11-13");
        assertThat(approved.has("waitingHours")).isFalse();
        assertThat(approved.has("returnedTimes")).isFalse();
    }

    @Test
    void BPA148_aTimeSheetRowNamesItsProjectAndAReturnedOneWhoReturnedItAndWhy() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.line("WP-910006", "E1201", "2026-11-12", "Cutting", 8, "Returned", null);
        f.line("WP-910006", "E1202", "2026-11-13", "Cutting", 8, "Approved", null);
        jdbc.update("INSERT INTO bpa.hours_decision (hours_submission_id, step, decision, reason, task_key, decided_by, decided_at, created_by, updated_by) "
                + "SELECT hs.id, 'Timekeeper', 'Returned', 'Hours above daily limit', 987001, 'timekeeper', now(), 'test', 'test' FROM bpa.hours_submission hs JOIN bpa.workpack w ON w.id = hs.workpack_id "
                + "WHERE w.workpack_number = 'WP-910006' AND hs.round_no = 2");

        JsonNode rows = ok(BASE + "time-sheets" + RANGE).path("rows");

        JsonNode returned = byKey(rows, "workDate", "2026-11-12");
        assertThat(returned.path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(returned.path("returnedBy").asText()).isEqualTo("Timekeeper");
        assertThat(returned.path("returnReason").asText()).isEqualTo("Hours above daily limit");
        JsonNode approved = byKey(rows, "workDate", "2026-11-13");
        assertThat(approved.path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(approved.has("returnedBy")).isFalse();
        assertThat(approved.has("returnReason")).isFalse();
    }

    @Test
    void BPA118_signalsCountRetractionsReopenedWeeksAndRowsNotRead() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.period("2026-11-12", "Locked");
        f.progress("WP-910006", "2026-11-12", 40.0, 30);
        jdbc.update("UPDATE bpa.progress_period SET status = 'Reopened', reopened_by = 'project-manager', reopened_at = TIMESTAMPTZ '2026-11-18 08:00:00+00', reopen_reason = 'Late hours' WHERE week_ending = DATE '2026-11-12'");
        f.retraction("WP-910006", "2026-11-12", null); // waiting: no decision
        f.retraction("WP-910006", "2026-11-12", "Approved"); // decided: not waiting
        f.completionRow("WP-910006", "Read");
        f.completionRow("WP-910006", "Invalid");
        f.completionRow("WP-910006", "UnknownWorkPack");

        JsonNode s = ok(BASE + "work" + RANGE).path("signals");

        assertThat(s.path("retractionsWaiting").asInt()).isEqualTo(1);
        assertThat(s.path("fmsRowsNotRead").asInt()).isEqualTo(2);
        // BPA-148: the rows behind the two counts, one each, for the Needs attention side panel
        assertThat(s.path("retractions")).hasSize(1);
        assertThat(s.path("retractions").get(0).path("workpackNumber").asText()).isEqualTo("WP-910006");
        assertThat(s.path("retractions").get(0).path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(s.path("fmsRowsNotReadList")).hasSize(2);
        assertThat(s.path("fmsRowsNotReadList").get(0).path("workpackNumber").asText()).isEqualTo("WP-910006");
        JsonNode week = s.path("reopenedWeeks").get(0);
        assertThat(week.path("weekEnding").asText()).isEqualTo("2026-11-12");
        assertThat(week.path("reopenedBy").asText()).isEqualTo("project-manager");
        assertThat(week.path("reason").asText()).isEqualTo("Late hours");
        assertThat(s.path("reopenedWeeks")).hasSize(1);
    }

    @Test
    void BPA118_signalsCarryTheCbsLinesWithBudgetActualAndEarned() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.period("2026-11-12", "Locked");
        f.activityProgress("A-2201", "2026-11-12", 30, 60.0);
        String cbs = jdbc.queryForObject("SELECT cbs_code_ref FROM bpa.cbs_activity WHERE activity_ref = 'A-2201'", String.class);
        jdbc.update("UPDATE bpa.cbs_forecast SET current_forecast_mh = 500 WHERE cbs_code_ref = ?", cbs);
        jdbc.update("DELETE FROM bpa.cbs_manhour_snapshot");
        jdbc.update("INSERT INTO bpa.cbs_manhour_snapshot (month, cbs_code_ref, activity_ref, approved_manhours, frozen_at, created_by, updated_by) VALUES (DATE '2026-10-01', ?, 'A-2201', 70, now(), 'test', 'test')", cbs);

        JsonNode line = byKey(ok(BASE + "work" + RANGE).path("signals").path("cbs"), "cbsCode", cbs);

        assertThat(line.path("budgetHours").decimalValue()).isEqualByComparingTo("500");
        assertThat(line.path("actualHours").decimalValue()).isEqualByComparingTo("70");
        assertThat(line.path("earnedHours").decimalValue()).isEqualByComparingTo("60");
    }

    @Test
    void BPA118_openTasksAreCountedByProjectAndGroup() {
        f.workpack("WP-910006", "A-2201", "Released", "AwaitingFile"); // production-team: Submit Worker assignment
        f.workpack("WP-910007", "A-2201", "Released", "Assigned"); // production-planner: no schedule
        f.workpack("WP-910008", "A-2202", "Released", "Assigned");
        f.schedule("WP-910008"); // scheduled: waits for nobody
        f.workpack("WP-910009", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910009", "Cutting", 100);
        f.line("WP-910009", "E1021", "2026-11-10", "Cutting", 8, "TK", null); // timekeeper

        JsonNode tasks = ok(BASE + "work" + RANGE).path("openTasks");

        assertThat(count(tasks, "PRJ-139", "production-team")).isEqualTo(1);
        assertThat(count(tasks, "PRJ-139", "production-planner")).as("WP-910006 and WP-910007 are Released with no schedule, as the role card counts them").isEqualTo(2);
        assertThat(count(tasks, "PRJ-139", "timekeeper")).isEqualTo(1);
        assertThat(count(tasks, "PRJ-139", "ppc-team")).isZero();
        assertThat(count(tasks, "PRJ-139", "production-supervisor")).isZero();
        assertThat(tasks.toString()).as("no due date is stored on a task, so no overdue figure (Q9)").doesNotContain("overdue");
    }

    @Test
    void BPA118_taskRowsNameEachOpenTaskWithItsWorkPackProjectAndWait() {
        f.workpack("WP-910006", "A-2201", "Released", "AwaitingFile"); // production-team: Submit Worker assignment
        f.workpack("WP-910007", "A-2201", "Released", "Assigned"); // production-planner: Schedule Work Pack
        f.workpack("WP-910009", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910009", "Cutting", 100);
        f.line("WP-910009", "E1021", "2026-11-10", "Cutting", 8, "TK", null); // timekeeper: Validate hours

        JsonNode rows = ok(BASE + "work" + RANGE).path("taskRows");

        JsonNode submit = taskRow(rows, "production-team", "WP-910006");
        assertThat(submit.path("projectRef").asText()).isEqualTo("PRJ-139");
        assertThat(submit.path("task").asText()).isEqualTo("Submit Worker assignment");
        assertThat(submit.path("waitHours").asDouble()).as("a wait since the Work Pack last changed, never negative").isGreaterThanOrEqualTo(0.0);
        assertThat(taskRow(rows, "production-planner", "WP-910007").path("task").asText()).isEqualTo("Schedule Work Pack");
        assertThat(taskRow(rows, "timekeeper", "WP-910009").path("task").asText()).isEqualTo("Validate hours");
        long total = 0;
        for (JsonNode t : ok(BASE + "work" + RANGE).path("openTasks")) {
            total += t.path("count").asLong();
        }
        long listed = 0;
        for (JsonNode r : rows) {
            if (!"time-method-analyst".equals(r.path("group").asText()) && !"project-engineer".equals(r.path("group").asText())) { // those two come from Camunda, not counted in openTasks
                listed++;
            }
        }
        assertThat(listed).as("one row for each task the counts add up").isEqualTo(total);
    }

    private static JsonNode taskRow(JsonNode rows, String group, String workpack) {
        for (JsonNode r : rows) {
            if (group.equals(r.path("group").asText()) && workpack.equals(r.path("workpackNumber").asText())) {
                return r;
            }
        }
        throw new AssertionError("no task row for " + group + " " + workpack + " in " + rows);
    }

    @Test
    void BPA118_theNewFieldsHoldOnlyTheProjectsOfLeadership() {
        // PRJ-142 is not the user's: its Work Pack, reopened week and unread row must show nowhere
        otherProject();
        jdbc.update("INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by) VALUES ('PRJ-142', 'Synthetic Skid Package C', 'Planned', 'Not started', 'test', 'test')");
        f.workpack("WP-910031", "A-2401", "Draft", null);
        f.workpack("WP-910032", "A-2401", "Released", "AwaitingFile");
        f.period("2026-11-12", "Locked");
        f.progress("WP-910032", "2026-11-12", 40.0, 30);
        jdbc.update("UPDATE bpa.progress_period SET status = 'Reopened', reopened_by = 'project-manager', reopened_at = now(), reopen_reason = 'Other project' WHERE week_ending = DATE '2026-11-12'");
        f.retraction("WP-910032", "2026-11-12", null);
        f.completionRow("WP-910032", "Invalid");

        JsonNode work = ok(BASE + "work" + RANGE);

        assertThat(work.path("readiness").path("drafts").asInt()).isZero();
        assertThat(work.path("signals").path("retractionsWaiting").asInt()).isZero();
        assertThat(work.path("signals").path("fmsRowsNotRead").asInt()).isZero();
        assertThat(work.path("signals").path("reopenedWeeks")).isEmpty();
        assertThat(work.path("openTasks")).isEmpty();
        assertThat(work.path("taskRows")).isEmpty();
        assertThat(byKey(ok(BASE + "projects").path("rows"), "projectRef", "PRJ-142")).as("not the user's project").isNull();
    }

    @Test
    void BPA118_workerRowsCarryTheDepartmentAndTheYardSupervisor() {
        f.workpack("WP-910006", "A-2201", "In Progress", "Assigned");
        f.phase("WP-910006", "Cutting", 100);
        f.yard("Yard A", "E1301", "Synthetic Yard Supervisor A");
        f.line("WP-910006", "E1021", "2026-11-10", "Cutting", 8, "Approved", null); // Yard A
        f.line("WP-910006", "E1150", "2026-11-10", "Cutting", 8, "Approved", null); // Yard B: no supervisor row

        JsonNode rows = ok(BASE + "workers" + RANGE).path("rows");

        JsonNode a = byKey(rows, "badgeNo", "E1021");
        assertThat(a.path("department").asText()).isEqualTo("Fabrication");
        assertThat(a.path("yardSupervisor").asText()).isEqualTo("Synthetic Yard Supervisor A");
        JsonNode b = byKey(rows, "badgeNo", "E1150");
        assertThat(b.path("department").asText()).isEqualTo("Assembly");
        assertThat(b.has("yardSupervisor")).as("no yard row, no supervisor").isFalse();
    }

    private static int count(JsonNode tasks, String project, String group) {
        for (JsonNode t : tasks) {
            if (project.equals(t.path("projectRef").asText()) && group.equals(t.path("group").asText())) {
                return t.path("count").asInt();
            }
        }
        return 0;
    }
}
