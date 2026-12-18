package com.lcs.star.bpa;

import static com.lcs.star.bpa.AssignmentFlow.CONFIRM;
import static com.lcs.star.bpa.AssignmentFlow.CREATE;
import static com.lcs.star.bpa.CamundaSteps.awaitOpenTask;
import static com.lcs.star.bpa.CamundaSteps.json;
import static com.lcs.star.bpa.CamundaSteps.toJson;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.lcs.star.bpa.api.TestBrowser;
import com.lcs.star.bpa.config.DemoProjectAssignment;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
 * BPA-148 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-148.md): the live journeys run ON TOP of the prototype's dataset and show in the same tables and figures.
 * The Work Pack journey starts a NEW Work Pack in a seeded project through the real flow (a seeded Work Pack has no Camunda process); the time sheet journey books hours on a SEEDED
 * Assigned Work Pack through the same API the Book hours screen uses. Today is Monday 2026-11-23 06:00 UTC: week 47 is a progress period (closed to booking, as in the BPA-139 demo),
 * and the week ending 26 Nov has none, so a booking on 23 Nov is accepted. The clock the demo stack needs is the same: BPA_CLOCK_TODAY=2026-11-23 (docs/showcase/epic1-epic2-demo.md).
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AssignmentFileApiTest.TestClockConfig.class)
class PrototypeDatasetJourneyTest {

    static final Instant MONDAY = Instant.parse("2026-11-23T06:00:00Z");
    static final String WORK = "/api/v1/me/dashboard/work";
    static final String SHEETS = "/api/v1/me/dashboard/time-sheets?from=2026-11-20&to=2026-11-26";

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
        registry.add("spring.flyway.locations", () -> "classpath:db/migration,classpath:db/demo,classpath:db/demo-prototype");
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AssignmentFileApiTest.TestClock clock;

    private AssignmentFlow flow;

    @BeforeEach
    void background() {
        clock.set(MONDAY);
        new RevisionFlow(port, jdbc).seedAppUsers();
        new DemoProjectAssignment(jdbc).assign();
        flow = new AssignmentFlow(port, jdbc);
    }

    private JsonNode ok(String persona, String path) {
        HttpResponse<String> response = flow.loggedInAs(persona).get(path);
        assertThat(response.statusCode()).as(persona + " " + path + ": " + response.body()).isEqualTo(200);
        return json(response.body());
    }

    private static int count(JsonNode work, String status) {
        for (JsonNode column : work.path("statuses")) {
            if (status.equals(column.path("status").asText())) {
                return column.path("count").asInt();
            }
        }
        return 0;
    }

    private double workerHours(String badge) {
        for (JsonNode r : ok("supervisor", "/api/v1/me/dashboard/workers?from=2026-11-20&to=2026-11-26").path("rows")) {
            if (badge.equals(r.path("badgeNo").asText())) {
                return r.path("hours").asDouble();
            }
        }
        return 0;
    }

    @Test
    void BPA148_aNewWorkPackInASeededProjectAddsToTheSeededListAndCounts() {
        String project = jdbc.queryForObject("SELECT min(project_ref) FROM bpa.project_info WHERE project_ref LIKE 'FC-%' AND stage = 'In Progress'", String.class);
        String activity = jdbc.queryForObject("SELECT min(a.activity_ref) FROM bpa.activity a JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE b.project_ref = ?", String.class, project);
        String drawing = jdbc.queryForObject("SELECT min(drawing_ref) FROM bpa.drawing WHERE project_ref = ?", String.class, project);
        String material = jdbc.queryForObject("SELECT min(material_ref) FROM bpa.material_reservation WHERE drawing_ref = ?", String.class, drawing);
        int draftsBefore = count(ok("time-method-analyst", WORK), "Draft");
        int listBefore = ok("time-method-analyst", "/api/v1/workpacks").size();

        TestBrowser analyst = flow.loggedInAs("time-method-analyst");
        HttpResponse<String> started = analyst.post("/api/v1/workpacks", "{\"projectRef\":\"" + project + "\"}");
        assertThat(started.statusCode()).as("POST /api/v1/workpacks: " + started.body()).isEqualTo(201);
        long instance = Long.parseLong(json(started.body()).path("processInstanceKey").asText());
        String create = awaitOpenTask(instance, CREATE).path("userTaskKey").asText();
        Map<String, Object> variables = new LinkedHashMap<>();
        variables.put("activityRef", activity);
        variables.put("drawingRef", drawing);
        variables.put("phases", List.of(Map.of("phase", "Cutting", "manhours", 150)));
        variables.put("materials", List.of(Map.of("materialRef", material, "phase", "Cutting")));
        variables.put("departmentRef", "Fabrication");
        // BPA-148: the Date to complete lies inside the activity baseline, so the last baseline day is used.
        String completion = jdbc.queryForObject("SELECT coalesce(baseline_end, DATE '2026-12-30')::text FROM bpa.activity WHERE activity_ref = ?", String.class, activity);
        variables.put("completionDate", completion);
        HttpResponse<String> done = analyst.post("/api/v1/tasks/" + create + "/complete", toJson(Map.of("variables", variables)));
        assertThat(done.statusCode()).as("complete Create: " + done.body()).isEqualTo(204);
        awaitOpenTask(instance, CONFIRM);

        UUID id = jdbc.queryForObject("SELECT id FROM bpa.workpack WHERE process_instance_key = ?", UUID.class, instance);
        String number = jdbc.queryForObject("SELECT workpack_number FROM bpa.workpack WHERE id = ?", String.class, id);
        assertThat(number).as("a live number, not one of the seed's WP-8xxxxx").doesNotStartWith("WP-8");
        assertThat(count(ok("time-method-analyst", WORK), "Draft")).as("the Draft column of the work chart counts the new Work Pack too").isEqualTo(draftsBefore + 1);
        assertThat(ok("time-method-analyst", "/api/v1/workpacks").size()).as("and the Work Packs list").isEqualTo(listBefore + 1);
        assertThat(jdbc.queryForObject("SELECT b.project_ref FROM bpa.workpack w JOIN bpa.activity a ON a.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = a.wbs_ref WHERE w.id = ?",
                String.class, id)).as("in the seeded project").isEqualTo(project);
        CamundaSteps.cancelInstancesWaitingAt(CONFIRM);
    }

    @Test
    void BPA148_hoursBookedOnASeededWorkPackMoveTheManHoursAndTimeSheetFigures() {
        Map<String, Object> target = jdbc.queryForMap("""
                SELECT t.id AS timesheet, k.employee_ref AS badge, w.workpack_number AS number, p.phase AS phase
                  FROM bpa.workpack w
                  JOIN bpa.workpack_phase p ON p.workpack_id = w.id
                  JOIN bpa.worker_assignment a ON a.workpack_id = w.id AND a.flag IS NULL
                  JOIN bpa.worker k ON k.id = a.worker_id
                  JOIN bpa.digital_timesheet t ON t.workpack_id = w.id AND t.worker_id = a.worker_id
                 WHERE w.workpack_number LIKE 'WP-8%' AND w.status = 'In Progress' AND w.assignment_state = 'Assigned'
                   AND NOT EXISTS (SELECT 1 FROM bpa.hours_submission s WHERE s.workpack_id = w.id AND s.outcome IS NULL)
                   AND p.manhours - coalesce((SELECT sum(l.hours) FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet x ON x.id = l.digital_timesheet_id
                                               WHERE x.workpack_id = w.id AND l.phase = p.phase AND l.status <> 'Rejected'), 0) >= 8
                   AND NOT EXISTS (SELECT 1 FROM bpa.worker_leave v WHERE v.worker_id = t.worker_id AND DATE '2026-11-23' BETWEEN v.leave_from AND v.leave_to)
                   AND NOT EXISTS (SELECT 1 FROM bpa.digital_timesheet_line l WHERE l.digital_timesheet_id = t.id AND l.work_date = DATE '2026-11-23')
                   AND NOT EXISTS (SELECT 1 FROM bpa.digital_timesheet_line l JOIN bpa.digital_timesheet x ON x.id = l.digital_timesheet_id WHERE x.worker_id = t.worker_id AND l.work_date = DATE '2026-11-23')
                 ORDER BY w.workpack_number, k.employee_ref LIMIT 1""");
        double hoursBefore = workerHours(String.valueOf(target.get("badge")));
        int rowsBefore = ok("supervisor", SHEETS).path("rows").size();

        HttpResponse<String> booked = flow.loggedInAs("supervisor").post("/api/v1/digital-timesheets/" + target.get("timesheet") + "/lines",
                toJson(Map.of("workDate", "2026-11-23", "phase", target.get("phase"), "hours", 8)));

        assertThat(booked.statusCode()).as("book 8 h for " + target.get("badge") + " on " + target.get("number") + ": " + booked.body()).isEqualTo(201);
        assertThat(ok("supervisor", SHEETS).path("rows").size()).as("the time sheet list of the week gains the line").isEqualTo(rowsBefore + 1);
        assertThat(jdbc.queryForObject("SELECT status FROM bpa.digital_timesheet_line WHERE id = ?::uuid", String.class, json(booked.body()).path("id").asText())).isEqualTo("Draft");
        assertThat(workerHours(String.valueOf(target.get("badge")))).as("the Worker's hours of the week in the manpower list (Approved and Draft lines count)").isEqualTo(hoursBefore + 8);
        assertThat(ok("supervisor", "/api/v1/me/dashboard/work-pack-hours?from=2026-11-20&to=2026-11-26").path("rows")).as("the Work Pack appears in the hours of the week").isNotEmpty();
    }
}
