package com.lcs.star.bpa.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lcs.star.bpa.adapter.CamundaIdentityClient;
import com.lcs.star.bpa.adapter.CamundaIdentityClient.CamundaUser;
import com.lcs.star.bpa.adapter.CamundaProcessClient;
import com.lcs.star.bpa.adapter.CamundaTaskClient;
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
import org.junit.jupiter.api.AfterEach;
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
 * BPA-147 checkpoint 2 (plan section 6, "Live and bell"), the chat half: a message reaches another user's OPEN stream, and only the users who may read it; the bell counts unread messages from the
 * user's first bell use. One test per rule, named {@code BPA147_<camelCase>}. Built on the Build Lead's decision, without the Product Owner's approval. The Camunda task client is a mock (no task is
 * open), so the task side of the bell is zero here; the task side is {@code BellTaskApiTest}, against the real engine. Background as {@code ChatApiTest}: WP-910101 on PRJ-139 (time-method-analyst,
 * project-engineer, supervisor and production-team have it), WP-910102 on PRJ-142 (production-planner has it).
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "camunda.client.enabled=false")
@Testcontainers
class ChatLiveApiTest {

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

    @MockitoBean
    CamundaTaskClient tasks;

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

    static int run;
    Instant start;
    final List<SseReader> open = new ArrayList<>();

    @BeforeEach
    void background() {
        start = T0.plusSeconds(3600L * run++);
        clock.set(start);
        jdbc.update("DELETE FROM bpa.bell_state");
        jdbc.update("DELETE FROM bpa.chat_read_marker");
        jdbc.update("DELETE FROM bpa.chat_message");
        jdbc.update("DELETE FROM bpa.chat_thread");
        jdbc.update("DELETE FROM bpa.notification");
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

    @AfterEach
    void closeStreams() {
        open.forEach(SseReader::close);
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

    /** Logs the user in and opens the stream; the reader sees what arrives. */
    private SseReader stream(String username) {
        TestBrowser browser = as(username);
        HttpResponse<java.io.InputStream> response = browser.openStream("/api/v1/me/stream");
        assertThat(response.statusCode()).as("stream of " + username).isEqualTo(200);
        SseReader reader = new SseReader(response.body());
        open.add(reader);
        return reader;
    }

    private static String body(String text) {
        Map<String, Object> map = new HashMap<>();
        map.put("body", text);
        try {
            return JSON.writeValueAsString(map);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static JsonNode json(String text) {
        try {
            return JSON.readTree(text);
        } catch (Exception e) {
            throw new IllegalStateException(text, e);
        }
    }

    private static JsonNode json(HttpResponse<String> response) {
        return json(response.body());
    }

    private HttpResponse<String> sendToWorkPack(TestBrowser browser, String workpack, String text) {
        return browser.post("/api/v1/workpacks/" + workpack + "/chat/messages", body(text));
    }

    private HttpResponse<String> sendDirect(TestBrowser browser, String peer, String text) {
        return browser.post("/api/v1/chat/direct/" + peer + "/messages", body(text));
    }

    private JsonNode bell(TestBrowser browser) {
        HttpResponse<String> response = browser.get("/api/v1/me/bell");
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return json(response);
    }

    // --- live delivery ----------------------------------------------------------------------------------------------------

    @Test
    void BPA147_aMessageInAWorkPackThreadReachesAnotherUsersOpenStreamWithinTwoSeconds() {
        SseReader b = stream(B);
        HttpResponse<String> sent = sendToWorkPack(as(A), MINE, "Drawing DWG-118 is ready");

        SseReader.Event event = b.next("chat-message", 2000);

        assertThat(event).as("B's open stream received the message").isNotNull();
        JsonNode data = json(event.data());
        assertThat(data.path("kind").asText()).isEqualTo("WorkPack");
        assertThat(data.path("workpackNumber").asText()).isEqualTo(MINE);
        assertThat(data.path("sender").asText()).isEqualTo(A);
        assertThat(data.path("preview").asText()).isEqualTo("Drawing DWG-118 is ready");
        assertThat(data.path("seq").asLong()).isEqualTo(json(sent).path("seq").asLong());
        assertThat(data.path("threadId").asText()).isEqualTo(json(sent).path("threadId").asText());
        assertThat(data.has("peer")).as("a Work Pack event names no peer").isFalse();
        assertThat(event.id()).as("the event id is the message seq").isEqualTo(Long.toString(data.path("seq").asLong()));
    }

    @Test
    void BPA147_aMessageDoesNotReachAUserOutsideTheProject() {
        SseReader planner = stream(C); // PRJ-142 only
        SseReader peer = stream(B);

        sendToWorkPack(as(A), MINE, "Only for PRJ-139");

        assertThat(peer.next("chat-message", 2000)).as("a user of the project gets it").isNotNull();
        assertThat(planner.nothing("chat-message", 1500)).as("a user of another project gets nothing").isTrue();
    }

    @Test
    void BPA147_aDirectMessageReachesThePeerOnlyAndNamesTheSenderAsPeer() {
        SseReader b = stream(B);
        SseReader other = stream("supervisor");

        sendDirect(as(A), B, "Is the print ready?");

        SseReader.Event event = b.next("chat-message", 2000);
        assertThat(event).isNotNull();
        JsonNode data = json(event.data());
        assertThat(data.path("kind").asText()).isEqualTo("Direct");
        assertThat(data.path("peer").asText()).as("for B the peer is the sender").isEqualTo(A);
        assertThat(data.has("workpackNumber")).isFalse();
        assertThat(other.nothing("chat-message", 1500)).as("a third user gets nothing").isTrue();
    }

    @Test
    void BPA147_theSendersOtherSessionAlsoReceivesTheMessage() {
        SseReader secondTab = stream(A);

        sendDirect(as(A), B, "from my other tab");

        SseReader.Event event = secondTab.next("chat-message", 2000);
        assertThat(event).isNotNull();
        assertThat(json(event.data()).path("peer").asText()).as("for the sender the peer is the other user").isEqualTo(B);
    }

    @Test
    void BPA147_aMessageThatIsRefusedIsPushedToNobody() {
        SseReader b = stream(B);

        assertThat(sendToWorkPack(as(A), MINE, "").statusCode()).isEqualTo(400);

        assertThat(b.nothing("chat-message", 1200)).isTrue();
    }

    @Test
    void BPA147_aStreamNeedsASession() {
        TestBrowser anonymous = new TestBrowser(port);
        anonymous.get("/api/v1/me");

        assertThat(anonymous.openStream("/api/v1/me/stream").statusCode()).isEqualTo(401);
        assertThat(anonymous.get("/api/v1/me/bell").statusCode()).isEqualTo(401);
        assertThat(anonymous.post("/api/v1/me/bell/tasks-seen", "{}").statusCode()).isEqualTo(401);
    }

    @Test
    void BPA147_aLeadershipOnlyUserGets403OnTheStreamAndTheBell() {
        TestBrowser leader = as(LEAD);

        assertThat(leader.openStream("/api/v1/me/stream").statusCode()).isEqualTo(403);
        assertThat(leader.get("/api/v1/me/bell").statusCode()).isEqualTo(403);
        assertThat(leader.post("/api/v1/me/bell/tasks-seen", "{}").statusCode()).isEqualTo(403);
    }

    @Test
    void BPA147_theStreamIsTextEventStreamAndNotBufferedOrCached() {
        HttpResponse<java.io.InputStream> response = as(A).openStream("/api/v1/me/stream");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Content-Type").orElse("")).startsWith("text/event-stream");
        assertThat(response.headers().firstValue("X-Accel-Buffering")).hasValue("no");
        assertThat(response.headers().firstValue("Cache-Control").orElse("")).contains("no-cache");
        SseReader reader = new SseReader(response.body());
        open.add(reader);
    }

    // --- the bell: chat ---------------------------------------------------------------------------------------------------

    @Test
    void BPA147_theBellCountsUnreadMessagesFromTheFirstBellUseAndNotBefore() {
        sendToWorkPack(as(A), MINE, "before B ever used the bell");
        TestBrowser b = as(B);
        assertThat(bell(b).path("messages").asInt()).as("the first use sets the baseline: older messages are not new").isZero();

        clock.set(start.plusSeconds(60));
        sendToWorkPack(as(A), MINE, "after the first use");
        sendDirect(as(A), B, "direct after");

        JsonNode now = bell(b);
        assertThat(now.path("messages").asInt()).isEqualTo(2);
        assertThat(now.path("tasks").asInt()).isZero();
        assertThat(now.path("total").asInt()).isEqualTo(2);
    }

    @Test
    void BPA147_theSendersOwnMessagesDoNotRaiseTheirBell() {
        TestBrowser a = as(A);
        bell(a);
        clock.set(start.plusSeconds(60));

        sendToWorkPack(a, MINE, "mine");
        sendDirect(a, B, "mine too");

        assertThat(bell(a).path("total").asInt()).isZero();
    }

    @Test
    void BPA147_aUserOutsideTheProjectIsNotCountedForItsMessages() {
        TestBrowser planner = as(C);
        bell(planner);
        clock.set(start.plusSeconds(60));

        sendToWorkPack(as(A), MINE, "PRJ-139 only");

        assertThat(bell(planner).path("messages").asInt()).isZero();
    }

    @Test
    void BPA147_markingAThreadReadLowersTheBellAndANewMessageRaisesItAgain() {
        TestBrowser b = as(B);
        bell(b);
        clock.set(start.plusSeconds(60));
        TestBrowser a = as(A);
        sendDirect(a, B, "one");
        sendDirect(a, B, "two");
        assertThat(bell(b).path("messages").asInt()).isEqualTo(2);
        String thread = json(b.get("/api/v1/chat/threads")).get(0).path("id").asText();

        b.post("/api/v1/chat/threads/" + thread + "/read", "{\"upToSeq\":999999999}");
        assertThat(bell(b).path("messages").asInt()).isZero();

        sendDirect(a, B, "three");
        assertThat(bell(b).path("messages").asInt()).isEqualTo(1);
    }

    @Test
    void BPA147_theBellListsTheNewestMessagesFirstWithAtMostTenItems() {
        TestBrowser b = as(B);
        bell(b);
        TestBrowser a = as(A);
        for (int i = 1; i <= 12; i++) {
            clock.set(start.plusSeconds(60L + i));
            sendDirect(a, B, "message " + i);
            if (i % 25 == 0) {
                a = as(A);
            }
        }

        JsonNode now = bell(b);

        assertThat(now.path("messages").asInt()).as("the count is all of them").isEqualTo(12);
        assertThat(now.path("items")).as("the list is the newest ten").hasSize(10);
        JsonNode first = now.path("items").get(0);
        assertThat(first.path("kind").asText()).isEqualTo("Message");
        assertThat(first.path("text").asText()).isEqualTo("message 12");
        assertThat(first.path("title").asText()).isEqualTo(A);
        assertThat(first.path("peer").asText()).isEqualTo(A);
        assertThat(now.path("items").get(9).path("text").asText()).isEqualTo("message 3");
    }

    @Test
    void BPA147_aDrawingRevisedNoticeNeverAddsToTheBell() {
        TestBrowser b = as(B);
        bell(b);
        jdbc.update("""
                INSERT INTO bpa.notification (workpack_id, drawing_ref, revision, recipient_username, channel, kind, message, sent_at, created_by, updated_by)
                SELECT id, 'DWG-118', 'B', ?, 'InSystem', 'DrawingRevision', 'Drawing DWG-118 revised', now(), 'test', 'test' FROM bpa.workpack WHERE workpack_number = ?""", B, MINE);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.notification", Integer.class)).isEqualTo(1);

        JsonNode now = bell(b);

        assertThat(now.path("total").asInt()).as("the notice stays where it is, not on the bell").isZero();
        assertThat(json(b.get("/api/v1/me/notifications")).size()).as("and is still listed there").isEqualTo(1);
    }

    @Test
    void BPA147_tasksSeenIsIdempotentAndNeedsNoBody() {
        TestBrowser b = as(B);

        assertThat(b.post("/api/v1/me/bell/tasks-seen", "{}").statusCode()).isEqualTo(204);
        assertThat(b.post("/api/v1/me/bell/tasks-seen", "{}").statusCode()).isEqualTo(204);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.bell_state WHERE username = ?", Integer.class, B)).isEqualTo(1);
    }

    @Test
    void BPA147_theBellStateIsPerUser() {
        bell(as(A));
        bell(as(B));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.bell_state", Integer.class)).isEqualTo(2);
    }
}
