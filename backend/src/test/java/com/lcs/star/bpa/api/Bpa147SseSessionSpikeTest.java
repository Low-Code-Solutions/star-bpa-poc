package com.lcs.star.bpa.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.lcs.star.bpa.adapter.CamundaIdentityClient;
import com.lcs.star.bpa.adapter.CamundaIdentityClient.CamundaUser;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSessionEvent;
import jakarta.servlet.http.HttpSessionListener;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.web.servlet.ServletListenerRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * BPA-147, checkpoint 0 (the BPA-25 rule): what the real SecurityConfig, session and LeadershipScopeFilter do to a long-lived text/event-stream response. A throwaway controller in this test (never
 * production code) streams a tick every 300 ms for {@code timeout} ms through a {@link SseEmitter}; sessions last one second, as in {@code IdleSessionTest}. Measures: does a stream outlive the session,
 * does stream activity refresh the session, what a reconnect with the expired cookie gets, what a leadership-only user gets, how an emitter timeout ends the response, and whether many open streams
 * block other requests. Results go to {@code target/bpa147-sse-session.txt}. Measurements, not scenarios, with NO timing assertion (only status codes and that streams delivered). Tagged {@code spike},
 * so the default test run (and CI) leaves it out; run it with {@code ./mvnw -Dbpa.excluded-groups=none -Dtest=Bpa147SseSessionSpikeTest test}.
 */
@Tag("spike")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "camunda.client.enabled=false")
@Testcontainers
class Bpa147SseSessionSpikeTest {

    private static final StringBuilder REPORT = new StringBuilder();

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

    @LocalServerPort
    int port;

    @MockitoBean
    CamundaIdentityClient camunda;

    @TestConfiguration
    static class Spike {
        @Bean
        ServletListenerRegistrationBean<HttpSessionListener> oneSecondSessions() {
            return new ServletListenerRegistrationBean<>(new HttpSessionListener() {
                @Override
                public void sessionCreated(HttpSessionEvent event) {
                    event.getSession().setMaxInactiveInterval(1);
                }
            });
        }

        @Bean
        SpikeStream spikeStream() {
            return new SpikeStream();
        }
    }

    @RestController
    static class SpikeStream {
        private final ScheduledExecutorService ticks = Executors.newScheduledThreadPool(2);

        @GetMapping(value = "/api/v1/me/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
        SseEmitter stream(@RequestParam(defaultValue = "5000") long timeout, HttpServletResponse response) {
            response.setHeader("X-Accel-Buffering", "no");
            SseEmitter emitter = new SseEmitter(timeout);
            int[] n = {0};
            var task = ticks.scheduleAtFixedRate(() -> {
                try {
                    emitter.send(SseEmitter.event().name("tick").id(Integer.toString(++n[0])).data("{\"sent\":" + System.currentTimeMillis() + "}"));
                } catch (IOException | IllegalStateException e) {
                    emitter.completeWithError(e);
                }
            }, 0, 300, TimeUnit.MILLISECONDS);
            emitter.onCompletion(() -> task.cancel(false));
            emitter.onTimeout(() -> task.cancel(false));
            emitter.onError(e -> task.cancel(false));
            return emitter;
        }
    }

    @AfterAll
    static void report() throws Exception {
        Files.writeString(Path.of("target", "bpa147-sse-session.txt"), REPORT.toString());
        System.out.println(REPORT);
    }

    private void persona(String username, String group) {
        when(camunda.verify(username, "right")).thenReturn(Optional.of(new CamundaUser(username, List.of(group))));
    }

    /** Reads a stream until it ends or {@code maxMs} pass: the arrival times of the ticks, how it ended. */
    private static String read(HttpResponse<java.io.InputStream> response, long startedNs, long maxMs, List<Long> ticksAtMs) {
        try (var reader = new BufferedReader(new InputStreamReader(response.body(), StandardCharsets.UTF_8))) {
            long until = startedNs + maxMs * 1_000_000;
            String line;
            while (System.nanoTime() < until && (line = reader.readLine()) != null) {
                if (line.startsWith("event:")) {
                    ticksAtMs.add((System.nanoTime() - startedNs) / 1_000_000);
                }
            }
            return System.nanoTime() >= until ? "still open at " + maxMs + " ms" : "ended cleanly (end of stream)";
        } catch (IOException e) {
            return "ended with an exception: " + e.getClass().getSimpleName() + " " + e.getMessage();
        }
    }

    @Test
    void BPA147_spikeAStreamOutlivesTheSessionAndDoesNotRefreshIt() throws Exception {
        persona("time-method-analyst", "time-method-analyst");
        var browser = new TestBrowser(port);
        assertThat(browser.login("time-method-analyst", "right").statusCode()).isEqualTo(200);
        long t0 = System.nanoTime();
        var response = browser.openStream("/api/v1/me/stream?timeout=6000");
        assertThat(response.statusCode()).isEqualTo(200);
        String contentType = response.headers().firstValue("Content-Type").orElse("?");
        List<Long> ticks = new ArrayList<>();
        String ended = read(response, t0, 9000, ticks);
        long endedAt = (System.nanoTime() - t0) / 1_000_000;
        long afterExpiry = ticks.stream().filter(ms -> ms > 1000).count();
        int me = browser.get("/api/v1/me").statusCode();
        REPORT.append("== A. A stream with a one-second session (emitter timeout 6000 ms) ==\n");
        REPORT.append("content type: ").append(contentType).append("; X-Accel-Buffering: ").append(response.headers().firstValue("X-Accel-Buffering").orElse("absent")).append('\n');
        REPORT.append("ticks received: ").append(ticks.size()).append(", of them after the session had expired (after 1 s): ").append(afterExpiry).append('\n');
        REPORT.append("the stream ").append(ended).append(" after ").append(endedAt).append(" ms\n");
        REPORT.append("GET /api/v1/me with the same cookie after the stream ended: ").append(me).append(" (a stream's writes do not refresh the session)\n");
        assertThat(ticks).isNotEmpty();
    }

    @Test
    void BPA147_spikeReconnectWithTheExpiredSessionAnswers401() throws Exception {
        persona("time-method-analyst", "time-method-analyst");
        var browser = new TestBrowser(port);
        assertThat(browser.login("time-method-analyst", "right").statusCode()).isEqualTo(200);
        Thread.sleep(2500);
        var expired = browser.openStream("/api/v1/me/stream");
        var anonymous = new TestBrowser(port).openStream("/api/v1/me/stream");
        REPORT.append("== B. Reconnect ==\n");
        REPORT.append("expired session: status ").append(expired.statusCode()).append(", content type ").append(expired.headers().firstValue("Content-Type").orElse("?")).append('\n');
        REPORT.append("no session at all: status ").append(anonymous.statusCode()).append('\n');
        assertThat(expired.statusCode()).isEqualTo(401);
        assertThat(anonymous.statusCode()).isEqualTo(401);
    }

    @Test
    void BPA147_spikeLeadershipOnlyIs403AndAnotherGroupIs200WithoutACsrfToken() throws Exception {
        persona("leader", "leadership");
        persona("time-method-analyst", "time-method-analyst");
        var leader = new TestBrowser(port);
        assertThat(leader.login("leader", "right").statusCode()).isEqualTo(200);
        var refused = leader.openStream("/api/v1/me/stream?timeout=1000");
        var analyst = new TestBrowser(port);
        assertThat(analyst.login("time-method-analyst", "right").statusCode()).isEqualTo(200);
        var allowed = analyst.openStream("/api/v1/me/stream?timeout=1000");
        REPORT.append("== C. Groups ==\n");
        REPORT.append("leadership-only user: status ").append(refused.statusCode()).append('\n');
        REPORT.append("time-method-analyst (a GET with no X-XSRF-TOKEN header, as EventSource sends it): status ").append(allowed.statusCode()).append('\n');
        allowed.body().close();
        assertThat(refused.statusCode()).isEqualTo(403);
        assertThat(allowed.statusCode()).isEqualTo(200);
    }

    @Test
    void BPA147_spikeManyOpenStreamsDoNotBlockOtherRequests() throws Exception {
        persona("time-method-analyst", "time-method-analyst");
        // a session that lasts: this test needs the cookie to stay valid while the streams are open, so it logs in right before each probe call
        int streams = 250; // more than Tomcat's 200 request threads: an emitter must not hold one
        List<java.io.InputStream> open = new ArrayList<>();
        var browser = new TestBrowser(port);
        long openedFrom = System.nanoTime();
        int refused = 0;
        for (int i = 0; i < streams; i++) {
            browser.login("time-method-analyst", "right"); // a fresh one-second session for each open
            var r = browser.openStream("/api/v1/me/stream?timeout=20000");
            if (r.statusCode() == 200) {
                open.add(r.body());
            } else {
                refused++;
            }
        }
        long openedMs = (System.nanoTime() - openedFrom) / 1_000_000;
        // a fresh login, then probes while all streams are open
        assertThat(browser.login("time-method-analyst", "right").statusCode()).isEqualTo(200);
        List<Long> probes = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            long t = System.nanoTime();
            int status = browser.get("/api/v1/me").statusCode();
            probes.add((System.nanoTime() - t) / 1_000_000);
            assertThat(status).isIn(200, 401);
        }
        probes.sort(Long::compare);
        REPORT.append("== D. ").append(streams).append(" open streams (more than the 200 request threads) ==\n");
        REPORT.append("opened ").append(open.size()).append(" of ").append(streams).append(" (refused ").append(refused).append(") in ").append(openedMs).append(" ms\n");
        REPORT.append("20 other requests while they are open: median ").append(probes.get(10)).append(" ms, worst ").append(probes.get(19)).append(" ms\n");
        for (var in : open) {
            in.close();
        }
    }
}
