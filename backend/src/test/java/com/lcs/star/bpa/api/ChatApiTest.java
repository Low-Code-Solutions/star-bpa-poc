package com.lcs.star.bpa.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lcs.star.bpa.adapter.CamundaIdentityClient;
import com.lcs.star.bpa.adapter.CamundaIdentityClient.CamundaUser;
import com.lcs.star.bpa.adapter.CamundaProcessClient;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-147 checkpoint 1 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-147.md, section 6, "Chat REST"): Work Pack threads and direct messages over REST. One test per rule, named
 * {@code BPA147_<camelCase>} (the Story has no Jira scenario names: Atlassian was not connected). Built on the Build Lead's decision, without the Product Owner's approval. Texts that no story states
 * ("Message is required", ...) are ASSUMPTIONs of the plan. The background: the persona users as app_user rows, time-method-analyst, project-engineer and supervisor on PRJ-139 only,
 * production-planner on PRJ-142 only, WP-910101 on PRJ-139 and WP-910102 on PRJ-142. The rule for a Work Pack thread is ProjectScope (BPA-77); the clock is settable (S9).
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "camunda.client.enabled=false")
@Testcontainers
class ChatApiTest {

    static final String MINE = "WP-910101"; // PRJ-139
    static final String OTHER = "WP-910102"; // PRJ-142
    static final String A = "time-method-analyst";
    static final String B = "project-engineer";
    static final String C = "production-planner"; // PRJ-142 only
    static final String LEAD = "leadership";
    static final List<String> PERSONAS = List.of("time-method-analyst", "project-engineer", "production-planner", "production-team", "ppc-team", "supervisor",
            "workpack-owner", "timekeeper", "production-supervisor", "project-manager", "cost-controller", "leadership");
    static final Instant T0 = Instant.parse("2026-10-21T06:00:00Z");
    static final ObjectMapper JSON = new ObjectMapper();

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

    @LocalServerPort
    int port;

    @MockitoBean
    CamundaIdentityClient camunda;

    @MockitoBean
    CamundaProcessClient processes;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    SettableClock clock;

    @TestConfiguration
    static class TestClockConfig {
        @Bean
        @Primary
        SettableClock settableClock() {
            return new SettableClock();
        }
    }

    /** A clock the test can move (S9). */
    static final class SettableClock extends Clock {
        private volatile Instant now = T0;

        void set(Instant instant) {
            now = instant;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(now, zone);
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    /** Each test starts an hour after the one before, so the in-memory rate limit of one test never counts against the next (the windows live as long as the application context). */
    static int run;
    Instant start;

    @BeforeEach
    void background() {
        start = T0.plusSeconds(3600L * run++);
        clock.set(start);
        jdbc.update("DELETE FROM bpa.chat_read_marker");
        jdbc.update("DELETE FROM bpa.chat_message");
        jdbc.update("DELETE FROM bpa.chat_thread");
        jdbc.update("DELETE FROM bpa.audit_log WHERE table_name LIKE 'chat_%'");
        for (String username : PERSONAS) {
            jdbc.update("INSERT INTO bpa.app_user (username, employee_ref, email, created_by, updated_by) VALUES (?, ?, ?, 'test', 'test') ON CONFLICT (username) DO NOTHING",
                    username, "E-" + username, username + "@star.example");
            when(camunda.verify(username, "right")).thenReturn(Optional.of(new CamundaUser(username, List.of(username))));
        }
        jdbc.update("INSERT INTO bpa.project_job_code (project_ref, job_code_ref, created_by, updated_by) VALUES ('PRJ-142', 'JC-142', 'test', 'test') ON CONFLICT (project_ref) DO NOTHING");
        jdbc.update("INSERT INTO bpa.wbs (wbs_ref, project_ref, created_by, updated_by) VALUES ('14201', 'PRJ-142', 'test', 'test') ON CONFLICT (wbs_ref) DO NOTHING");
        jdbc.update("""
                INSERT INTO bpa.activity (activity_ref, activity_name, wbs_ref, created_by, updated_by)
                VALUES ('A-4201', 'Synthetic piping module M-42', '14201', 'test', 'test') ON CONFLICT (activity_ref) DO NOTHING""");
        jdbc.update("DELETE FROM bpa.workpack WHERE workpack_number IN (?, ?)", MINE, OTHER);
        insertWorkPack(MINE, "A-2201", 9000009101L);
        insertWorkPack(OTHER, "A-4201", 9000009102L);
        jdbc.update("DELETE FROM bpa.user_project");
        for (String user : List.of(A, B, "supervisor", "production-team")) {
            assign(user, "PRJ-139");
        }
        assign(C, "PRJ-142");
    }

    private void insertWorkPack(String number, String activity, long instance) {
        jdbc.update("""
                INSERT INTO bpa.workpack (workpack_number, activity_ref, drawing_ref, department_ref, completion_date, status, assignment_state, process_instance_key, created_by, updated_by)
                VALUES (?, ?, 'DWG-118', 'Fabrication', DATE '2026-11-30', 'Released', 'Assigned', ?, 'test', 'test')""", number, activity, instance);
    }

    private void assign(String username, String projectRef) {
        jdbc.update("INSERT INTO bpa.user_project (username, project_ref, created_by, updated_by) VALUES (?, ?, 'test', 'test') ON CONFLICT (username, project_ref) DO NOTHING", username, projectRef);
    }

    private TestBrowser as(String username) {
        TestBrowser browser = new TestBrowser(port);
        assertThat(browser.login(username, "right").statusCode()).as("login " + username).isEqualTo(200);
        return browser;
    }

    private static String body(String text, UUID clientRef) {
        Map<String, Object> map = new HashMap<>();
        map.put("body", text);
        if (clientRef != null) {
            map.put("clientRef", clientRef.toString());
        }
        try {
            return JSON.writeValueAsString(map);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static JsonNode json(HttpResponse<String> response) {
        try {
            return JSON.readTree(response.body());
        } catch (Exception e) {
            throw new IllegalStateException(response.body(), e);
        }
    }

    private HttpResponse<String> sendToWorkPack(TestBrowser browser, String workpack, String text) {
        return browser.post("/api/v1/workpacks/" + workpack + "/chat/messages", body(text, null));
    }

    private HttpResponse<String> sendDirect(TestBrowser browser, String peer, String text) {
        return browser.post("/api/v1/chat/direct/" + peer + "/messages", body(text, null));
    }

    private static void assertProblem(HttpResponse<String> response, int status, String detail) {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
        assertThat(response.headers().firstValue("Content-Type")).hasValueSatisfying(t -> assertThat(t).startsWith("application/problem+json"));
        assertThat(json(response).path("detail").asText()).isEqualTo(detail);
    }

    private int count(String table) {
        return jdbc.queryForObject("SELECT count(*) FROM bpa." + table, Integer.class);
    }

    // --- sending to a Work Pack thread ---------------------------------------------------------------------------------------

    @Test
    void BPA147_aValidMessageIsStoredAndReturned() {
        HttpResponse<String> response = sendToWorkPack(as(A), MINE, "Drawing DWG-118 is ready");

        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        JsonNode message = json(response);
        assertThat(message.path("sender").asText()).isEqualTo(A);
        assertThat(message.path("body").asText()).isEqualTo("Drawing DWG-118 is ready");
        assertThat(message.path("sentAt").asText()).as("the injected clock").isEqualTo(start.toString());
        assertThat(message.path("seq").asLong()).isPositive();
        assertThat(message.path("id").asText()).isNotBlank();
        assertThat(message.path("threadId").asText()).isNotBlank();
        assertThat(count("chat_message")).isEqualTo(1);
        assertThat(count("chat_thread")).isEqualTo(1);
    }

    @Test
    void BPA147_theAuditLogHasTheMessageButNotItsBody() {
        sendToWorkPack(as(A), MINE, "A private sentence nobody should find in the audit log");

        List<Map<String, Object>> rows = jdbc.queryForList("SELECT column_name, old_value, new_value, username FROM bpa.audit_log WHERE table_name = 'chat_message'");
        assertThat(rows).as("one audit row per business column (D64)").isNotEmpty();
        assertThat(rows).extracting(r -> r.get("username")).containsOnly(A);
        assertThat(rows).extracting(r -> String.valueOf(r.get("column_name"))).doesNotContain("body");
        assertThat(rows).extracting(r -> String.valueOf(r.get("new_value"))).noneMatch(v -> v.contains("private sentence"));
    }

    @Test
    void BPA147_aBlankMessageIsRefusedAndNothingIsStored() {
        TestBrowser browser = as(A);
        assertProblem(sendToWorkPack(browser, MINE, ""), 400, "Message is required");
        assertProblem(sendToWorkPack(browser, MINE, "   \n\t "), 400, "Message is required");
        assertProblem(browser.post("/api/v1/workpacks/" + MINE + "/chat/messages", "{}"), 400, "Message is required");
        assertThat(count("chat_message")).isZero();
        assertThat(count("chat_thread")).as("a refused first message creates no thread").isZero();
    }

    @Test
    void BPA147_2000CharactersAreAccepted() {
        assertThat(sendToWorkPack(as(A), MINE, "x".repeat(2000)).statusCode()).isEqualTo(201);
    }

    @Test
    void BPA147_2001CharactersAreRefused() {
        HttpResponse<String> response = sendToWorkPack(as(A), MINE, "x".repeat(2001));

        assertProblem(response, 400, "Message can have at most 2000 characters");
        assertThat(count("chat_message")).isZero();
    }

    @Test
    void BPA147_theLimitCountsCharactersNotUtf16Units() {
        TestBrowser browser = as(A);
        // an emoji is one character but two UTF-16 units: 2000 of them are accepted, 2001 are not
        assertThat(sendToWorkPack(browser, MINE, "😀".repeat(2000)).statusCode()).isEqualTo(201);
        assertProblem(sendToWorkPack(browser, MINE, "😀".repeat(2001)), 400, "Message can have at most 2000 characters");
    }

    @Test
    void BPA147_aControlCharacterIsRefusedButANewlineIsKept() {
        TestBrowser browser = as(A);
        assertProblem(sendToWorkPack(browser, MINE, "bell\u0007here"), 400, "Message contains characters that are not allowed");
        assertProblem(sendToWorkPack(browser, MINE, "nul\u0000here"), 400, "Message contains characters that are not allowed");
        HttpResponse<String> multiline = sendToWorkPack(browser, MINE, "line one\nline two");
        assertThat(multiline.statusCode()).isEqualTo(201);
        assertThat(json(multiline).path("body").asText()).isEqualTo("line one\nline two");
    }

    @Test
    void BPA147_htmlIsStoredAndReturnedVerbatimAsText() {
        String html = "<img src=x onerror=alert(1)> & <b>bold</b>";
        TestBrowser browser = as(A);

        HttpResponse<String> sent = sendToWorkPack(browser, MINE, html);

        assertThat(sent.statusCode()).isEqualTo(201);
        assertThat(json(sent).path("body").asText()).isEqualTo(html);
        assertThat(jdbc.queryForObject("SELECT body FROM bpa.chat_message", String.class)).isEqualTo(html);
        JsonNode page = json(browser.get("/api/v1/workpacks/" + MINE + "/chat"));
        assertThat(page.path("messages").get(0).path("body").asText()).isEqualTo(html);
    }

    @Test
    void BPA147_aUserOutsideTheProjectIsRefusedAndNothingIsStored() {
        TestBrowser planner = as(C); // PRJ-142 only; MINE is PRJ-139

        assertProblem(sendToWorkPack(planner, MINE, "Can I join?"), 403, "Project PRJ-139 is not assigned to you");
        assertProblem(planner.get("/api/v1/workpacks/" + MINE + "/chat"), 403, "Project PRJ-139 is not assigned to you");
        assertThat(count("chat_message")).isZero();
        assertThat(count("chat_thread")).isZero();
    }

    @Test
    void BPA147_anUnknownWorkPackIs404AndABadNumberIs400() {
        TestBrowser browser = as(A);
        assertProblem(sendToWorkPack(browser, "WP-999999", "Hello"), 404, "Work Pack not found");
        assertProblem(browser.get("/api/v1/workpacks/WP-999999/chat"), 404, "Work Pack not found");
        assertProblem(sendToWorkPack(browser, "WP-1", "Hello"), 400, "Workpack number must match WP-######");
    }

    @Test
    void BPA147_noSessionIs401() {
        TestBrowser anonymous = new TestBrowser(port);
        anonymous.get("/api/v1/me"); // sets the XSRF cookie, as the portal does

        assertThat(anonymous.post("/api/v1/workpacks/" + MINE + "/chat/messages", body("Hello", null)).statusCode()).isEqualTo(401);
        assertThat(anonymous.get("/api/v1/workpacks/" + MINE + "/chat").statusCode()).isEqualTo(401);
        assertThat(anonymous.get("/api/v1/chat/people").statusCode()).isEqualTo(401);
        assertThat(anonymous.get("/api/v1/chat/threads").statusCode()).isEqualTo(401);
    }

    @Test
    void BPA147_aLeadershipOnlyUserIsRefusedEverywhere() {
        TestBrowser leader = as(LEAD);

        assertThat(leader.get("/api/v1/chat/people").statusCode()).isEqualTo(403);
        assertThat(leader.get("/api/v1/chat/threads").statusCode()).isEqualTo(403);
        assertThat(leader.get("/api/v1/workpacks/" + MINE + "/chat").statusCode()).isEqualTo(403);
        assertThat(sendToWorkPack(leader, MINE, "Hello").statusCode()).isEqualTo(403);
        assertThat(sendDirect(leader, A, "Hello").statusCode()).isEqualTo(403);
    }

    @Test
    void BPA147_theThirtyFirstMessageInAMinuteIsRefusedAndTheThirtiethWasAccepted() {
        TestBrowser browser = as("supervisor");
        for (int i = 1; i <= 30; i++) {
            assertThat(sendToWorkPack(browser, MINE, "message " + i).statusCode()).as("message " + i).isEqualTo(201);
        }

        assertProblem(sendToWorkPack(browser, MINE, "message 31"), 429, "Too many messages; wait a moment");
        assertThat(count("chat_message")).isEqualTo(30);

        clock.set(start.plusSeconds(61));
        assertThat(sendToWorkPack(browser, MINE, "message 32").statusCode()).as("the window has moved on").isEqualTo(201);
    }

    @Test
    void BPA147_theLimitIsPerUser() {
        TestBrowser busy = as("supervisor");
        for (int i = 1; i <= 30; i++) {
            sendToWorkPack(busy, MINE, "message " + i);
        }
        assertThat(sendToWorkPack(busy, MINE, "one more").statusCode()).isEqualTo(429);

        assertThat(sendToWorkPack(as(A), MINE, "Hello").statusCode()).as("another user is not limited").isEqualTo(201);
    }

    @Test
    void BPA147_theSameClientRefTwiceStoresOneMessage() {
        TestBrowser browser = as(A);
        UUID ref = UUID.randomUUID();

        HttpResponse<String> first = browser.post("/api/v1/workpacks/" + MINE + "/chat/messages", body("Sent once", ref));
        HttpResponse<String> again = browser.post("/api/v1/workpacks/" + MINE + "/chat/messages", body("Sent once", ref));

        assertThat(first.statusCode()).isEqualTo(201);
        assertThat(again.statusCode()).as("a replay answers the stored message").isEqualTo(200);
        assertThat(json(again).path("id").asText()).isEqualTo(json(first).path("id").asText());
        assertThat(json(again).path("seq").asLong()).isEqualTo(json(first).path("seq").asLong());
        assertThat(count("chat_message")).isEqualTo(1);
    }

    @Test
    void BPA147_aClientRefIsPerSenderAndOptional() {
        UUID ref = UUID.randomUUID();
        assertThat(as(A).post("/api/v1/workpacks/" + MINE + "/chat/messages", body("From A", ref)).statusCode()).isEqualTo(201);
        assertThat(as(B).post("/api/v1/workpacks/" + MINE + "/chat/messages", body("From B", ref)).statusCode()).as("the same ref from another sender").isEqualTo(201);
        TestBrowser browser = as(A);
        assertThat(sendToWorkPack(browser, MINE, "no ref").statusCode()).isEqualTo(201);
        assertThat(sendToWorkPack(browser, MINE, "no ref").statusCode()).as("without a ref nothing is de-duplicated").isEqualTo(201);
        assertThat(count("chat_message")).isEqualTo(4);
    }

    @Test
    void BPA147_aClientRefThatIsNotAUuidIsRefused() {
        HttpResponse<String> response = as(A).post("/api/v1/workpacks/" + MINE + "/chat/messages", "{\"body\":\"Hello\",\"clientRef\":\"not-a-uuid\"}");

        assertProblem(response, 400, "Client reference must be a UUID");
    }

    // --- reading a Work Pack thread ------------------------------------------------------------------------------------------

    @Test
    void BPA147_messagesComeOldestFirstAndAfterSeqReturnsOnlyLaterOnes() {
        TestBrowser browser = as(A);
        List<Long> seqs = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            seqs.add(json(sendToWorkPack(browser, MINE, "m" + i)).path("seq").asLong());
        }

        JsonNode all = json(as(B).get("/api/v1/workpacks/" + MINE + "/chat"));
        assertThat(all.path("messages")).hasSize(5);
        assertThat(all.path("messages").get(0).path("body").asText()).isEqualTo("m1");
        assertThat(all.path("messages").get(4).path("body").asText()).isEqualTo("m5");
        assertThat(all.path("hasMore").asBoolean()).isFalse();
        assertThat(all.path("threadId").asText()).isNotBlank();
        assertThat(count("chat_thread")).as("one thread for the Work Pack").isEqualTo(1);

        JsonNode later = json(as(B).get("/api/v1/workpacks/" + MINE + "/chat?afterSeq=" + seqs.get(1)));
        assertThat(later.path("messages")).hasSize(3);
        assertThat(later.path("messages").get(0).path("body").asText()).isEqualTo("m3");
    }

    @Test
    void BPA147_limitPagesTheThreadAndHasMoreSaysSo() {
        TestBrowser browser = as(A);
        for (int i = 1; i <= 5; i++) {
            sendToWorkPack(browser, MINE, "m" + i);
        }

        JsonNode page = json(browser.get("/api/v1/workpacks/" + MINE + "/chat?limit=2"));

        assertThat(page.path("messages")).hasSize(2);
        assertThat(page.path("messages").get(0).path("body").asText()).isEqualTo("m1");
        assertThat(page.path("hasMore").asBoolean()).isTrue();
    }

    @Test
    void BPA147_aLimitOf100IsAcceptedAnd101And0AreRefused() {
        TestBrowser browser = as(A);
        assertThat(browser.get("/api/v1/workpacks/" + MINE + "/chat?limit=100").statusCode()).isEqualTo(200);
        assertProblem(browser.get("/api/v1/workpacks/" + MINE + "/chat?limit=101"), 400, "afterSeq must be 0 or more and limit 1 to 100");
        assertProblem(browser.get("/api/v1/workpacks/" + MINE + "/chat?limit=0"), 400, "afterSeq must be 0 or more and limit 1 to 100");
        assertProblem(browser.get("/api/v1/workpacks/" + MINE + "/chat?afterSeq=-1"), 400, "afterSeq must be 0 or more and limit 1 to 100");
    }

    @Test
    void BPA147_aWorkPackWithNoMessagesHasAnEmptyPageAndNoThread() {
        JsonNode page = json(as(A).get("/api/v1/workpacks/" + MINE + "/chat"));

        assertThat(page.path("messages")).isEmpty();
        assertThat(page.path("hasMore").asBoolean()).isFalse();
        assertThat(page.has("threadId")).as("an absent property, not null (OpenAPI 3.1)").isFalse();
        assertThat(count("chat_thread")).as("reading creates no thread").isZero();
    }

    // --- direct messages ----------------------------------------------------------------------------------------------------

    @Test
    void BPA147_aDirectMessageIsStoredAndTheOtherUserSeesIt() {
        HttpResponse<String> sent = sendDirect(as(A), B, "Is the print ready?");

        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);
        JsonNode page = json(as(B).get("/api/v1/chat/direct/" + A));
        assertThat(page.path("messages")).hasSize(1);
        assertThat(page.path("messages").get(0).path("sender").asText()).isEqualTo(A);
        assertThat(page.path("messages").get(0).path("body").asText()).isEqualTo("Is the print ready?");
    }

    @Test
    void BPA147_aDirectMessageToYourselfIsRefused() {
        assertProblem(sendDirect(as(A), A, "Note to self"), 400, "You cannot message yourself");
        assertThat(count("chat_message")).isZero();
    }

    @Test
    void BPA147_aDirectMessageToAnUnknownUserIs404() {
        TestBrowser browser = as(A);
        assertProblem(sendDirect(browser, "nobody", "Hello"), 404, "User not found");
        assertProblem(browser.get("/api/v1/chat/direct/nobody"), 404, "User not found");
        assertThat(count("chat_message")).isZero();
    }

    @Test
    void BPA147_aToBAndBToAAreOneThread() {
        sendDirect(as(A), B, "from A");
        sendDirect(as(B), A, "from B");

        assertThat(count("chat_thread")).isEqualTo(1);
        JsonNode seenByA = json(as(A).get("/api/v1/chat/direct/" + B)).path("messages");
        JsonNode seenByB = json(as(B).get("/api/v1/chat/direct/" + A)).path("messages");
        assertThat(seenByA).hasSize(2);
        assertThat(seenByB).hasSize(2);
        assertThat(seenByA.get(0).path("body").asText()).isEqualTo("from A");
        assertThat(seenByA.get(1).path("body").asText()).isEqualTo("from B");
    }

    @Test
    void BPA147_aDirectThreadIsOnlyEverTheCallersThreadWithThePeer() {
        sendDirect(as(A), B, "secret between A and B");

        JsonNode plannerWithB = json(as(C).get("/api/v1/chat/direct/" + B));

        assertThat(plannerWithB.path("messages")).as("C asking for B gets the C and B thread, which is empty").isEmpty();
    }

    @Test
    void BPA147_theDirectMessageRulesAreTheSameAsForAWorkPackThread() {
        TestBrowser browser = as(A);
        assertProblem(sendDirect(browser, B, ""), 400, "Message is required");
        assertProblem(sendDirect(browser, B, "x".repeat(2001)), 400, "Message can have at most 2000 characters");
        assertThat(sendDirect(browser, B, "x".repeat(2000)).statusCode()).isEqualTo(201);
        assertThat(sendDirect(browser, B, "<script>alert(1)</script>").statusCode()).isEqualTo(201);
        assertThat(jdbc.queryForObject("SELECT body FROM bpa.chat_message ORDER BY seq DESC LIMIT 1", String.class)).isEqualTo("<script>alert(1)</script>");
    }

    @Test
    void BPA147_theDefaultIsThatEveryAuthenticatedUserMayBeMessaged() {
        // ASSUMPTION (Khitaba to confirm, Q1): any persona, even one in no project, may be messaged
        assertThat(sendDirect(as(A), "ppc-team", "Hello").statusCode()).isEqualTo(201);
        assertThat(sendDirect(as(C), A, "Hello from another project").statusCode()).isEqualTo(201);
    }

    @Test
    void BPA147_peopleAreEveryOtherUserByName() {
        JsonNode people = json(as(A).get("/api/v1/chat/people"));

        List<String> names = new ArrayList<>();
        people.forEach(p -> names.add(p.path("username").asText()));
        assertThat(names).doesNotContain(A).contains(B, C, "ppc-team");
        assertThat(names).isSorted();
    }

    @Test
    void BPA147_aLeadershipOnlyUserIsNotInThePeopleList() {
        // CP5 (Build Lead, 4 Dec 2026): leadership may not use chat (ADR 0005), so nobody can message or tag it: ASSUMPTION that its username is its group (09 S22)
        JsonNode people = json(as(A).get("/api/v1/chat/people"));

        List<String> names = new ArrayList<>();
        people.forEach(p -> names.add(p.path("username").asText()));
        assertThat(names).doesNotContain(LEAD);
    }

    @Test
    void BPA147_aDirectMessageToALeadershipOnlyUserIsNotFoundAndNothingIsStored() {
        TestBrowser a = as(A);

        assertProblem(sendDirect(a, LEAD, "Can you read this?"), 404, "User not found");
        assertProblem(a.get("/api/v1/chat/direct/" + LEAD), 404, "User not found");
        assertThat(json(a.get("/api/v1/chat/threads"))).isEmpty();
    }

    // --- threads, unread and mark read -------------------------------------------------------------------------------------

    @Test
    void BPA147_theSendersOwnMessageIsNotUnreadForTheSender() {
        TestBrowser a = as(A);
        sendDirect(a, B, "hello");
        sendToWorkPack(a, MINE, "hello pack");

        JsonNode threads = json(a.get("/api/v1/chat/threads"));

        assertThat(threads).hasSize(2);
        threads.forEach(t -> assertThat(t.path("unreadCount").asInt()).isZero());
    }

    @Test
    void BPA147_threadsListsWorkPackAndDirectThreadsWithTheirUnread() {
        TestBrowser a = as(A);
        sendDirect(a, B, "direct one");
        sendDirect(a, B, "direct two");
        sendToWorkPack(a, MINE, "pack one");

        JsonNode threads = json(as(B).get("/api/v1/chat/threads"));

        assertThat(threads).hasSize(2);
        JsonNode direct = find(threads, "Direct");
        JsonNode pack = find(threads, "WorkPack");
        assertThat(direct.path("peer").asText()).isEqualTo(A);
        assertThat(direct.has("workpackNumber")).isFalse();
        assertThat(direct.path("unreadCount").asInt()).isEqualTo(2);
        assertThat(direct.path("lastMessagePreview").asText()).isEqualTo("direct two");
        assertThat(pack.path("workpackNumber").asText()).isEqualTo(MINE);
        assertThat(pack.has("peer")).isFalse();
        assertThat(pack.path("unreadCount").asInt()).isEqualTo(1);
    }

    @Test
    void BPA147_aWorkPackThreadIsListedOnlyForUsersWhoMayReadTheWorkPack() {
        sendToWorkPack(as(A), MINE, "pack one");

        assertThat(json(as(C).get("/api/v1/chat/threads"))).as("C is on PRJ-142 only").isEmpty();
        assertThat(json(as(B).get("/api/v1/chat/threads"))).hasSize(1);
    }

    @Test
    void BPA147_markReadIsIdempotentClampsAndNeverLowersTheMarker() {
        sendDirect(as(A), B, "one");
        long second = json(sendDirect(as(A), B, "two")).path("seq").asLong();
        long third = json(sendDirect(as(A), B, "three")).path("seq").asLong();
        TestBrowser b = as(B);
        String thread = json(b.get("/api/v1/chat/threads")).get(0).path("id").asText();
        assertThat(json(b.get("/api/v1/chat/threads")).get(0).path("unreadCount").asInt()).isEqualTo(3);

        assertThat(b.post("/api/v1/chat/threads/" + thread + "/read", "{\"upToSeq\":" + second + "}").statusCode()).isEqualTo(204);
        assertThat(json(b.get("/api/v1/chat/threads")).get(0).path("unreadCount").asInt()).isEqualTo(1);

        assertThat(b.post("/api/v1/chat/threads/" + thread + "/read", "{\"upToSeq\":" + second + "}").statusCode()).as("again: idempotent").isEqualTo(204);
        assertThat(json(b.get("/api/v1/chat/threads")).get(0).path("unreadCount").asInt()).isEqualTo(1);

        assertThat(b.post("/api/v1/chat/threads/" + thread + "/read", "{\"upToSeq\":1}").statusCode()).isEqualTo(204);
        assertThat(json(b.get("/api/v1/chat/threads")).get(0).path("unreadCount").asInt()).as("a lower seq never lowers the marker").isEqualTo(1);

        assertThat(b.post("/api/v1/chat/threads/" + thread + "/read", "{\"upToSeq\":999999999}").statusCode()).isEqualTo(204);
        assertThat(json(b.get("/api/v1/chat/threads")).get(0).path("unreadCount").asInt()).isZero();
        assertThat(jdbc.queryForObject("SELECT last_read_seq FROM bpa.chat_read_marker WHERE username = ?", Long.class, B)).as("clamped to the thread's last seq").isEqualTo(third);
    }

    @Test
    void BPA147_aNewMessageAfterReadingIsUnreadAgain() {
        TestBrowser a = as(A);
        sendDirect(a, B, "one");
        TestBrowser b = as(B);
        String thread = json(b.get("/api/v1/chat/threads")).get(0).path("id").asText();
        b.post("/api/v1/chat/threads/" + thread + "/read", "{\"upToSeq\":999999999}");

        sendDirect(a, B, "two");

        assertThat(json(b.get("/api/v1/chat/threads")).get(0).path("unreadCount").asInt()).isEqualTo(1);
    }

    @Test
    void BPA147_markReadOfAThreadYouAreNotPartOfIsRefused() {
        sendDirect(as(A), B, "private");
        String direct = jdbc.queryForObject("SELECT id::text FROM bpa.chat_thread WHERE kind = 'Direct'", String.class);
        sendToWorkPack(as(A), MINE, "pack");
        String pack = jdbc.queryForObject("SELECT id::text FROM bpa.chat_thread WHERE kind = 'WorkPack'", String.class);
        TestBrowser planner = as(C);

        assertProblem(planner.post("/api/v1/chat/threads/" + direct + "/read", "{\"upToSeq\":1}"), 404, "Thread not found");
        assertProblem(planner.post("/api/v1/chat/threads/" + pack + "/read", "{\"upToSeq\":1}"), 403, "Project PRJ-139 is not assigned to you");
        assertProblem(planner.post("/api/v1/chat/threads/" + UUID.randomUUID() + "/read", "{\"upToSeq\":1}"), 404, "Thread not found");
        assertThat(count("chat_read_marker")).isZero();
    }

    private static JsonNode find(JsonNode threads, String kind) {
        for (JsonNode thread : threads) {
            if (kind.equals(thread.path("kind").asText())) {
                return thread;
            }
        }
        throw new AssertionError("no " + kind + " thread in " + threads);
    }
}
