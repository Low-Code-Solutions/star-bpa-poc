package com.lcs.star.bpa.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.lcs.star.bpa.adapter.CamundaIdentityClient;
import com.lcs.star.bpa.adapter.CamundaIdentityClient.CamundaUser;
import com.lcs.star.bpa.adapter.CamundaProcessClient;
import com.lcs.star.bpa.adapter.CamundaTaskClient;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-147 checkpoint 2, the life of a stream (the CP0 spike found that a stream outlives its session and that nginx cuts a silent one at 60 s): the server sends a heartbeat comment, ends every stream at
 * its timeout (so an expired session cannot keep receiving), and keeps at most three streams a user. Short settings for the test: heartbeat 300 ms, timeout 2500 ms, three streams a user. The defaults
 * are 20 s, 5 minutes and 3 (ASSUMPTIONs of the plan, Q9). Built on the Build Lead's decision, without the Product Owner's approval.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {"camunda.client.enabled=false", "bpa.stream.heartbeat-ms=300",
        "bpa.stream.emitter-timeout-ms=2500", "bpa.stream.max-per-user=3"})
@Testcontainers
class StreamLifecycleApiTest {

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

    final List<SseReader> open = new ArrayList<>();

    @BeforeEach
    void background() {
        for (String username : List.of("time-method-analyst", "project-engineer")) {
            jdbc.update("INSERT INTO bpa.app_user (username, employee_ref, email, created_by, updated_by) VALUES (?, ?, ?, 'test', 'test') ON CONFLICT (username) DO NOTHING",
                    username, "E-" + username, username + "@star.example");
            when(camunda.verify(username, "right")).thenReturn(Optional.of(new CamundaUser(username, List.of(username))));
        }
    }

    @AfterEach
    void closeStreams() {
        open.forEach(SseReader::close);
    }

    private SseReader stream(TestBrowser browser) {
        HttpResponse<java.io.InputStream> response = browser.openStream("/api/v1/me/stream");
        assertThat(response.statusCode()).isEqualTo(200);
        SseReader reader = new SseReader(response.body());
        open.add(reader);
        return reader;
    }

    private TestBrowser as(String username) {
        TestBrowser browser = new TestBrowser(port);
        assertThat(browser.login(username, "right").statusCode()).isEqualTo(200);
        return browser;
    }

    @Test
    void BPA147_aQuietStreamGetsHeartbeatCommentsSoAProxyDoesNotCutIt() throws InterruptedException {
        SseReader reader = stream(as("time-method-analyst"));

        Thread.sleep(1100);

        assertThat(reader.comments()).as("at least two heartbeats in about a second").isGreaterThanOrEqualTo(2);
        assertThat(reader.ended()).isFalse();
    }

    @Test
    void BPA147_everyStreamEndsAtItsTimeoutSoAnExpiredSessionCannotKeepReceiving() {
        SseReader reader = stream(as("time-method-analyst"));

        assertThat(reader.endsWithin(1500)).as("still open before the timeout").isFalse();
        assertThat(reader.endsWithin(2500)).as("ended by the server at about 2.5 s").isTrue();
    }

    @Test
    void BPA147_aFourthStreamOfOneUserClosesTheOldestAndTheOthersStay() throws InterruptedException {
        TestBrowser browser = as("time-method-analyst");
        SseReader first = stream(browser);
        SseReader second = stream(browser);
        SseReader third = stream(browser);

        SseReader fourth = stream(browser);

        assertThat(first.endsWithin(1000)).as("the oldest is closed").isTrue();
        Thread.sleep(300);
        assertThat(second.ended()).isFalse();
        assertThat(third.ended()).isFalse();
        assertThat(fourth.ended()).isFalse();
    }

    @Test
    void BPA147_theCapIsPerUser() throws InterruptedException {
        TestBrowser a = as("time-method-analyst");
        SseReader one = stream(a);
        stream(a);
        stream(a);
        stream(as("project-engineer"));
        stream(as("project-engineer"));

        Thread.sleep(300);

        assertThat(one.ended()).as("another user's streams do not count against this user").isFalse();
    }

    @Test
    void BPA147_aClosedStreamIsForgottenSoItDoesNotCountAgainstTheCap() throws InterruptedException {
        TestBrowser browser = as("time-method-analyst");
        SseReader a = stream(browser);
        SseReader b = stream(browser);
        SseReader c = stream(browser);
        a.close();
        Thread.sleep(800); // the next heartbeat finds the closed connection
        SseReader d = stream(browser);

        Thread.sleep(300);

        assertThat(b.ended()).as("the closed one made room: nothing else is closed").isFalse();
        assertThat(c.ended()).isFalse();
        assertThat(d.ended()).isFalse();
    }
}
